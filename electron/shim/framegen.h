// Quadros extras nos jogos de Switch: entre dois quadros do jogo, a ponte mostra um que ela mesma desenha (framegen.comp).
// O jogo entrega um quadro; a imagem do meio entra no lugar dele na hora, e ele aparece meio intervalo depois, por uma
// linha de execução própria. Em troca, a resposta aos botões atrasa esse meio intervalo.
// Ligado por LAUNCHER_FRAMES=<arquivo> com a linha frame_gen=2, relido na ordem "reload"; frame_fps=1 escreve na tela os
// quadros por segundo do jogo e os que chegam à tela. Funções do Vulkan do programa
// são trocadas (hook_import); a fila e as imagens da janela passam a ter duas usuárias, daí a trava.
#define VK_NO_PROTOTYPES
#include <vulkan/vulkan.h>
#include "framegen_spv.h"

enum { FG_LEVELS = 5, FG_MAX = 8, FG_SLOTS = 6, FG_SETS = 1 + (FG_LEVELS - 1) + FG_LEVELS + 2 };
enum { LUMA, DOWN, MATCH, SMOOTH, WARP, STAGES };
#define FG_BLOCK 4
#define FG_COUNT_MS 500.0 // de quanto em quanto tempo o contador muda
#define FG_BREAK_MS 250.0 // pausa ou carregamento: o quadro anterior já não serve

#define FG_FUNCTIONS(X) X(vkGetPhysicalDeviceMemoryProperties) X(vkCreateImage) X(vkDestroyImage) X(vkGetImageMemoryRequirements) X(vkAllocateMemory) X(vkFreeMemory) \
    X(vkBindImageMemory) X(vkCreateImageView) X(vkDestroyImageView) X(vkCreateSampler) X(vkCreateShaderModule) X(vkDestroyShaderModule) X(vkCreateDescriptorSetLayout) \
    X(vkCreatePipelineLayout) X(vkCreateComputePipelines) X(vkCreateDescriptorPool) X(vkResetDescriptorPool) X(vkAllocateDescriptorSets) X(vkUpdateDescriptorSets) \
    X(vkCreateCommandPool) X(vkAllocateCommandBuffers) X(vkBeginCommandBuffer) X(vkEndCommandBuffer) X(vkCmdPipelineBarrier) X(vkCmdCopyImage) X(vkCmdBlitImage) \
    X(vkCmdBindPipeline) X(vkCmdBindDescriptorSets) X(vkCmdPushConstants) X(vkCmdDispatch) X(vkCreateSemaphore) X(vkCreateFence) X(vkWaitForFences) X(vkResetFences) \
    X(vkGetSwapchainImagesKHR) X(vkCreateBuffer) X(vkGetBufferMemoryRequirements) X(vkBindBufferMemory) X(vkMapMemory) X(vkCmdCopyBufferToImage)
#define FG_DECLARE(name) static PFN_##name fg_##name;
FG_FUNCTIONS(FG_DECLARE)
static PFN_vkCreateDevice real_vkCreateDevice;
static PFN_vkGetDeviceQueue real_vkGetDeviceQueue;
static PFN_vkCreateSwapchainKHR real_vkCreateSwapchainKHR;
static PFN_vkAcquireNextImageKHR real_vkAcquireNextImageKHR;
static PFN_vkQueuePresentKHR real_vkQueuePresentKHR;
static PFN_vkQueueSubmit real_vkQueueSubmit;
static PFN_vkQueueSubmit2 real_vkQueueSubmit2;
static PFN_vkQueueWaitIdle real_vkQueueWaitIdle;
static PFN_vkDeviceWaitIdle real_vkDeviceWaitIdle;
static PFN_vkGetDeviceProcAddr real_vkGetDeviceProcAddr;

typedef struct { VkImage image; VkImageView view; VkDeviceMemory memory; uint32_t width, height; } Picture;
typedef struct { VkCommandBuffer commands; VkFence fence; VkSemaphore acquired; } Slot;

static struct {
    CRITICAL_SECTION lock;
    HANDLE thread, wake;
    VkPhysicalDevice physical;
    VkDevice device;
    VkQueue queue;
    uint32_t family;
    int wanted, made, ready, broken; // pedido no menu; peças fixas prontas; ligado nesta janela; a placa recusou
    // Fixas do aparelho
    VkPipelineLayout layout;
    VkDescriptorSetLayout set_layout;
    VkPipeline stage[STAGES];
    VkSampler sampler;
    VkDescriptorPool sets;
    VkCommandPool pool;
    Slot slots[FG_SLOTS];
    int slot;
    VkSemaphore done[FG_MAX];
    VkBuffer text; // duas imagens do contador: uma na tela enquanto a outra é escrita
    uint32_t *text_pixels;
    // Da janela atual
    VkSwapchainKHR chain;
    VkImage window[FG_MAX];
    VkFormat format;
    uint32_t width, height;
    Picture frame[2], luma[2][FG_LEVELS], moves[FG_LEVELS + 1], middle;
    VkDescriptorSet set[2][FG_SETS];
    int fresh; // imagens recém-criadas, ainda sem formato
    // Andamento
    int current, previous; // qual das duas guarda o quadro novo; a outra tem um quadro anterior que serve?
    int pending;           // o quadro verdadeiro espera a vez
    double due, last, period, refresh;
    unsigned given, drawn, missed; // quadros do jogo, do meio e verdadeiros que não couberam
    // Contador
    int counter, text_side;
    uint32_t text_width, text_height;
    unsigned shown, counted_given, counted_shown; // shown: tudo o que foi para a tela
    double counted, game_rate, screen_rate;
} fg;

static double fg_now(void) {
    static LARGE_INTEGER rate;
    LARGE_INTEGER count;
    if (!rate.QuadPart) QueryPerformanceFrequency(&rate);
    QueryPerformanceCounter(&count);
    return (double)count.QuadPart * 1000.0 / (double)rate.QuadPart;
}

static void fg_read(void) {
    wchar_t file[1000];
    char line[200];
    DWORD size = GetEnvironmentVariableW(L"LAUNCHER_FRAMES", file, 1000);
    fg.wanted = fg.counter = 0;
    FILE *settings = size && size < 1000 ? _wfopen(file, L"r") : NULL;
    if (!settings) return;
    while (fgets(line, sizeof line, settings)) {
        if (!strncmp(line, "frame_gen=", 10)) fg.wanted = atoi(line + 10) > 1;
        if (!strncmp(line, "frame_fps=", 10)) fg.counter = atoi(line + 10) > 0;
    }
    fclose(settings);
}

// ---------- Peças ----------
static int fg_picture(Picture *picture, uint32_t width, uint32_t height, VkFormat format, VkImageUsageFlags usage) {
    VkPhysicalDeviceMemoryProperties memory;
    VkMemoryRequirements needs;
    VkImageCreateInfo info = {.sType = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO, .imageType = VK_IMAGE_TYPE_2D, .format = format, .extent = {width, height, 1}, .mipLevels = 1,
        .arrayLayers = 1, .samples = VK_SAMPLE_COUNT_1_BIT, .tiling = VK_IMAGE_TILING_OPTIMAL, .usage = usage | VK_IMAGE_USAGE_SAMPLED_BIT};
    picture->width = width;
    picture->height = height;
    if (fg_vkCreateImage(fg.device, &info, NULL, &picture->image)) return 0;
    fg_vkGetImageMemoryRequirements(fg.device, picture->image, &needs);
    fg_vkGetPhysicalDeviceMemoryProperties(fg.physical, &memory);
    uint32_t type = 0;
    while (type < memory.memoryTypeCount && !((needs.memoryTypeBits >> type & 1) && (memory.memoryTypes[type].propertyFlags & VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT))) type++;
    VkMemoryAllocateInfo space = {.sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO, .allocationSize = needs.size, .memoryTypeIndex = type};
    if (type == memory.memoryTypeCount || fg_vkAllocateMemory(fg.device, &space, NULL, &picture->memory) || fg_vkBindImageMemory(fg.device, picture->image, picture->memory, 0)) return 0;
    VkImageViewCreateInfo view = {.sType = VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO, .image = picture->image, .viewType = VK_IMAGE_VIEW_TYPE_2D, .format = format,
        .subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}};
    return !fg_vkCreateImageView(fg.device, &view, NULL, &picture->view);
}

static void fg_forget(Picture *picture) {
    if (picture->view) fg_vkDestroyImageView(fg.device, picture->view, NULL);
    if (picture->image) fg_vkDestroyImage(fg.device, picture->image, NULL);
    if (picture->memory) fg_vkFreeMemory(fg.device, picture->memory, NULL);
    memset(picture, 0, sizeof *picture);
}

enum { TEXT_WIDTH = 640, TEXT_HEIGHT = 96 };
/** Lugar do contador na memória. Sem ele, os quadros extras seguem funcionando. */
static void fg_make_text(void) {
    VkPhysicalDeviceMemoryProperties memory;
    VkMemoryRequirements needs;
    VkDeviceMemory space;
    void *pixels;
    const VkMemoryPropertyFlags wanted = VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT;
    VkBufferCreateInfo info = {.sType = VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO, .size = 2 * TEXT_WIDTH * TEXT_HEIGHT * 4, .usage = VK_BUFFER_USAGE_TRANSFER_SRC_BIT};
    fg.text_pixels = NULL;
    if (fg_vkCreateBuffer(fg.device, &info, NULL, &fg.text)) return;
    fg_vkGetBufferMemoryRequirements(fg.device, fg.text, &needs);
    fg_vkGetPhysicalDeviceMemoryProperties(fg.physical, &memory);
    uint32_t type = 0;
    while (type < memory.memoryTypeCount && !((needs.memoryTypeBits >> type & 1) && (memory.memoryTypes[type].propertyFlags & wanted) == wanted)) type++;
    VkMemoryAllocateInfo allocate = {.sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO, .allocationSize = needs.size, .memoryTypeIndex = type};
    if (type == memory.memoryTypeCount || fg_vkAllocateMemory(fg.device, &allocate, NULL, &space) || fg_vkBindBufferMemory(fg.device, fg.text, space, 0)
        || fg_vkMapMemory(fg.device, space, 0, VK_WHOLE_SIZE, 0, &pixels)) return;
    fg.text_pixels = pixels;
}

/** Um ponto do desenho do Windows (azul, verde, vermelho) no formato da janela do jogo. */
static uint32_t fg_pixel(uint32_t color) {
    uint32_t red = color >> 16 & 255, green = color >> 8 & 255, blue = color & 255;
    if (fg.format == VK_FORMAT_A2B10G10R10_UNORM_PACK32) return 3u << 30 | blue << 22 | green << 12 | red << 2;
    if (fg.format == VK_FORMAT_R8G8B8A8_UNORM || fg.format == VK_FORMAT_R8G8B8A8_SRGB) return 255u << 24 | blue << 16 | green << 8 | red;
    return 255u << 24 | color;
}
static int fg_can_write(void) {
    return fg.text_pixels && (fg.format == VK_FORMAT_B8G8R8A8_UNORM || fg.format == VK_FORMAT_B8G8R8A8_SRGB || fg.format == VK_FORMAT_R8G8B8A8_UNORM || fg.format == VK_FORMAT_R8G8B8A8_SRGB
        || fg.format == VK_FORMAT_A2B10G10R10_UNORM_PACK32);
}

/** Escreve "60 → 120 FPS": o que o jogo desenha e o que chega à tela. */
static void fg_write(void) {
    static HDC canvas;
    static uint32_t *drawing;
    static HFONT font;
    static int font_size;
    wchar_t parts[3][16];
    const COLORREF colors[3] = {RGB(255, 255, 255), RGB(150, 150, 150), RGB(255, 210, 63)};
    int size = max(14, min(64, (int)fg.height / 36)), x = size / 2;
    if (!canvas) {
        BITMAPINFO info = {.bmiHeader = {.biSize = sizeof info.bmiHeader, .biWidth = TEXT_WIDTH, .biHeight = -TEXT_HEIGHT, .biPlanes = 1, .biBitCount = 32}};
        canvas = CreateCompatibleDC(NULL);
        HBITMAP bitmap = CreateDIBSection(canvas, &info, DIB_RGB_COLORS, (void **)&drawing, NULL, 0);
        if (!bitmap) return;
        SelectObject(canvas, bitmap);
        SetBkMode(canvas, TRANSPARENT);
    }
    if (!drawing) return;
    if (size != font_size) {
        HFONT next = CreateFontW(-size, 0, 0, 0, FW_SEMIBOLD, 0, 0, 0, DEFAULT_CHARSET, 0, 0, ANTIALIASED_QUALITY, 0, L"Segoe UI");
        SelectObject(canvas, next);
        if (font) DeleteObject(font);
        font = next;
        font_size = size;
    }
    memset(drawing, 0, TEXT_WIDTH * TEXT_HEIGHT * 4);
    swprintf(parts[0], 16, L"%.0f", fg.game_rate);
    swprintf(parts[1], 16, L"  \x2192  ");
    swprintf(parts[2], 16, L"%.0f FPS", fg.screen_rate);
    for (int i = 0; i < 3; i++) {
        SIZE space;
        SetTextColor(canvas, colors[i]);
        TextOutW(canvas, x, size / 8, parts[i], (int)wcslen(parts[i]));
        GetTextExtentPoint32W(canvas, parts[i], (int)wcslen(parts[i]), &space);
        x += space.cx;
    }
    GdiFlush();
    fg.text_side = !fg.text_side;
    fg.text_width = (uint32_t)min(x + size / 2, TEXT_WIDTH);
    fg.text_height = (uint32_t)min(size * 13 / 8, TEXT_HEIGHT);
    uint32_t *target = fg.text_pixels + fg.text_side * TEXT_WIDTH * TEXT_HEIGHT;
    for (int i = 0; i < TEXT_WIDTH * TEXT_HEIGHT; i++) target[i] = fg_pixel(drawing[i] & 0xFFFFFF);
}

/** O que serve para qualquer tamanho de janela. */
static int fg_make(void) {
    static const struct { const uint32_t *code; size_t size; } CODE[STAGES] = {
        {spv_luma, sizeof spv_luma}, {spv_down, sizeof spv_down}, {spv_match, sizeof spv_match}, {spv_smooth, sizeof spv_smooth}, {spv_warp, sizeof spv_warp}};
    if (fg.made) return 1;
    HMODULE vulkan = GetModuleHandleW(L"vulkan-1.dll");
#define FG_LOAD(name) if (!(fg_##name = (PFN_##name)(void *)GetProcAddress(vulkan, #name))) return 0;
    FG_FUNCTIONS(FG_LOAD)
    VkSamplerCreateInfo sampler = {.sType = VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO, .magFilter = VK_FILTER_LINEAR, .minFilter = VK_FILTER_LINEAR,
        .addressModeU = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE, .addressModeV = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE, .addressModeW = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE};
    VkDescriptorSetLayoutBinding bindings[4];
    for (uint32_t i = 0; i < 4; i++) bindings[i] = (VkDescriptorSetLayoutBinding){i, i < 3 ? VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER : VK_DESCRIPTOR_TYPE_STORAGE_IMAGE, 1, VK_SHADER_STAGE_COMPUTE_BIT, NULL};
    VkDescriptorSetLayoutCreateInfo set = {.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO, .bindingCount = 4, .pBindings = bindings};
    VkPushConstantRange push = {VK_SHADER_STAGE_COMPUTE_BIT, 0, 8};
    if (fg_vkCreateSampler(fg.device, &sampler, NULL, &fg.sampler) || fg_vkCreateDescriptorSetLayout(fg.device, &set, NULL, &fg.set_layout)) return 0;
    VkPipelineLayoutCreateInfo layout = {.sType = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO, .setLayoutCount = 1, .pSetLayouts = &fg.set_layout, .pushConstantRangeCount = 1, .pPushConstantRanges = &push};
    if (fg_vkCreatePipelineLayout(fg.device, &layout, NULL, &fg.layout)) return 0;
    for (int i = 0; i < STAGES; i++) {
        VkShaderModule module;
        VkShaderModuleCreateInfo code = {.sType = VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO, .codeSize = CODE[i].size, .pCode = CODE[i].code};
        if (fg_vkCreateShaderModule(fg.device, &code, NULL, &module)) return 0;
        VkComputePipelineCreateInfo pipeline = {.sType = VK_STRUCTURE_TYPE_COMPUTE_PIPELINE_CREATE_INFO, .layout = fg.layout,
            .stage = {.sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO, .stage = VK_SHADER_STAGE_COMPUTE_BIT, .module = module, .pName = "main"}};
        VkResult made = fg_vkCreateComputePipelines(fg.device, VK_NULL_HANDLE, 1, &pipeline, NULL, &fg.stage[i]);
        fg_vkDestroyShaderModule(fg.device, module, NULL);
        if (made) return 0;
    }
    VkDescriptorPoolSize sizes[2] = {{VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 2 * FG_SETS * 3}, {VK_DESCRIPTOR_TYPE_STORAGE_IMAGE, 2 * FG_SETS}};
    VkDescriptorPoolCreateInfo sets = {.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO, .maxSets = 2 * FG_SETS, .poolSizeCount = 2, .pPoolSizes = sizes};
    VkCommandPoolCreateInfo pool = {.sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO, .flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT, .queueFamilyIndex = fg.family};
    VkSemaphoreCreateInfo semaphore = {.sType = VK_STRUCTURE_TYPE_SEMAPHORE_CREATE_INFO};
    VkFenceCreateInfo fence = {.sType = VK_STRUCTURE_TYPE_FENCE_CREATE_INFO, .flags = VK_FENCE_CREATE_SIGNALED_BIT};
    if (fg_vkCreateDescriptorPool(fg.device, &sets, NULL, &fg.sets) || fg_vkCreateCommandPool(fg.device, &pool, NULL, &fg.pool)) return 0;
    for (int i = 0; i < FG_SLOTS; i++) {
        VkCommandBufferAllocateInfo one = {.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO, .commandPool = fg.pool, .level = VK_COMMAND_BUFFER_LEVEL_PRIMARY, .commandBufferCount = 1};
        if (fg_vkAllocateCommandBuffers(fg.device, &one, &fg.slots[i].commands) || fg_vkCreateFence(fg.device, &fence, NULL, &fg.slots[i].fence)
            || fg_vkCreateSemaphore(fg.device, &semaphore, NULL, &fg.slots[i].acquired)) return 0;
    }
    for (int i = 0; i < FG_MAX; i++) if (fg_vkCreateSemaphore(fg.device, &semaphore, NULL, &fg.done[i])) return 0;
    fg_make_text();
    return fg.made = 1;
}

static VkDescriptorSet fg_set(const Picture *a, const Picture *b, const Picture *c, const Picture *result) {
    const Picture *list[4] = {a, b, c, result};
    VkDescriptorSet set = VK_NULL_HANDLE;
    VkDescriptorSetAllocateInfo info = {.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO, .descriptorPool = fg.sets, .descriptorSetCount = 1, .pSetLayouts = &fg.set_layout};
    if (fg_vkAllocateDescriptorSets(fg.device, &info, &set)) return VK_NULL_HANDLE;
    for (uint32_t i = 0; i < 4; i++) {
        const Picture *one = list[i] ? list[i] : a;
        VkDescriptorImageInfo picture = {i < 3 ? fg.sampler : VK_NULL_HANDLE, one->view, VK_IMAGE_LAYOUT_GENERAL};
        VkWriteDescriptorSet write = {.sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, .dstSet = set, .dstBinding = i, .descriptorCount = 1,
            .descriptorType = i < 3 ? VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER : VK_DESCRIPTOR_TYPE_STORAGE_IMAGE, .pImageInfo = &picture};
        fg_vkUpdateDescriptorSets(fg.device, 1, &write, 0, NULL);
    }
    return set;
}

/** Imagens do tamanho da janela. */
static int fg_size(VkFormat format) {
    const VkImageUsageFlags storage = VK_IMAGE_USAGE_STORAGE_BIT, copied = VK_IMAGE_USAGE_TRANSFER_SRC_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT;
    int ok = fg_picture(&fg.middle, fg.width, fg.height, VK_FORMAT_R16G16B16A16_SFLOAT, storage | copied);
    for (int side = 0; side < 2; side++) {
        ok = ok && fg_picture(&fg.frame[side], fg.width, fg.height, format, copied);
        for (int i = 0; i < FG_LEVELS; i++) ok = ok && fg_picture(&fg.luma[side][i], max(fg.width >> (i + 1), 1), max(fg.height >> (i + 1), 1), VK_FORMAT_R8G8B8A8_UNORM, storage);
    }
    for (int i = 0; ok && i <= FG_LEVELS; i++) {
        const Picture *level = &fg.luma[0][i % FG_LEVELS]; // o último é o resultado alisado, do tamanho do primeiro
        ok = fg_picture(&fg.moves[i], (level->width + FG_BLOCK - 1) / FG_BLOCK, (level->height + FG_BLOCK - 1) / FG_BLOCK, VK_FORMAT_R16G16B16A16_SFLOAT, storage);
    }
    if (!ok || fg_vkResetDescriptorPool(fg.device, fg.sets, 0)) return 0;
    for (int side = 0; side < 2; side++) {
        VkDescriptorSet *set = fg.set[side];
        *set++ = fg_set(&fg.frame[side], NULL, NULL, &fg.luma[side][0]);
        for (int i = 1; i < FG_LEVELS; i++) *set++ = fg_set(&fg.luma[side][i - 1], NULL, NULL, &fg.luma[side][i]);
        for (int i = FG_LEVELS - 1; i >= 0; i--) *set++ = fg_set(&fg.luma[side][i], &fg.luma[!side][i], i < FG_LEVELS - 1 ? &fg.moves[i + 1] : NULL, &fg.moves[i]);
        *set++ = fg_set(&fg.moves[0], NULL, NULL, &fg.moves[FG_LEVELS]);
        *set++ = fg_set(&fg.frame[side], &fg.frame[!side], &fg.moves[FG_LEVELS], &fg.middle);
        for (int i = 0; i < FG_SETS; i++) if (!fg.set[side][i]) return 0;
    }
    return 1;
}

static void fg_drop(void) {
    fg.ready = fg.pending = fg.previous = 0;
    if (!fg.device) return;
    real_vkDeviceWaitIdle(fg.device);
    fg_forget(&fg.middle);
    for (int side = 0; side < 2; side++) { fg_forget(&fg.frame[side]); for (int i = 0; i < FG_LEVELS; i++) fg_forget(&fg.luma[side][i]); }
    for (int i = 0; i <= FG_LEVELS; i++) fg_forget(&fg.moves[i]);
}

// ---------- Um quadro ----------
static void fg_barrier(VkCommandBuffer commands, VkImage image, VkImageLayout from, VkImageLayout to) {
    VkImageMemoryBarrier barrier = {.sType = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER, .srcAccessMask = VK_ACCESS_MEMORY_WRITE_BIT, .dstAccessMask = VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT,
        .oldLayout = from, .newLayout = to, .srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED, .dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED, .image = image,
        .subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}};
    fg_vkCmdPipelineBarrier(commands, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, 0, 0, NULL, 0, NULL, 1, &barrier);
}
static void fg_settle(VkCommandBuffer commands) {
    VkMemoryBarrier barrier = {.sType = VK_STRUCTURE_TYPE_MEMORY_BARRIER, .srcAccessMask = VK_ACCESS_MEMORY_WRITE_BIT, .dstAccessMask = VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT};
    const VkPipelineStageFlags stages = VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_TRANSFER_BIT;
    fg_vkCmdPipelineBarrier(commands, stages, stages, 0, 1, &barrier, 0, NULL, 0, NULL);
}
static void fg_copy(VkCommandBuffer commands, VkImage from, VkImageLayout source, VkImage to, VkImageLayout target) {
    VkImageCopy area = {{VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}, {0, 0, 0}, {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}, {0, 0, 0}, {fg.width, fg.height, 1}};
    fg_vkCmdCopyImage(commands, from, source, to, target, 1, &area);
}
static void fg_run(VkCommandBuffer commands, int stage, VkDescriptorSet set, const Picture *result, int radius, int first) {
    int push[2] = {radius, first};
    fg_vkCmdBindPipeline(commands, VK_PIPELINE_BIND_POINT_COMPUTE, fg.stage[stage]);
    fg_vkCmdBindDescriptorSets(commands, VK_PIPELINE_BIND_POINT_COMPUTE, fg.layout, 0, 1, &set, 0, NULL);
    fg_vkCmdPushConstants(commands, fg.layout, VK_SHADER_STAGE_COMPUTE_BIT, 0, sizeof push, push);
    fg_vkCmdDispatch(commands, (result->width + 7) / 8, (result->height + 7) / 8, 1);
    fg_settle(commands);
}

/** Põe o contador no alto da imagem, que está pronta para receber cópias. */
static void fg_count(VkCommandBuffer commands, VkImage image) {
    double now = fg_now();
    if (!fg.counter || !fg_can_write()) return;
    if (now - fg.counted >= FG_COUNT_MS) {
        double time = now - fg.counted;
        int fair = time < FG_COUNT_MS * 3; // depois de uma pausa, a conta recomeça
        if (fair) { fg.game_rate = (fg.given - fg.counted_given) * 1000.0 / time; fg.screen_rate = (fg.shown - fg.counted_shown) * 1000.0 / time; }
        fg.counted = now;
        fg.counted_given = fg.given;
        fg.counted_shown = fg.shown;
        if (fair) fg_write();
    }
    if (!fg.text_width || fg.text_width + 24 > fg.width || fg.text_height + 24 > fg.height) return;
    VkBufferImageCopy area = {.bufferOffset = (VkDeviceSize)fg.text_side * TEXT_WIDTH * TEXT_HEIGHT * 4, .bufferRowLength = TEXT_WIDTH, .imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1},
        .imageOffset = {(int32_t)(fg.width - fg.text_width) / 2, 12, 0}, .imageExtent = {fg.text_width, fg.text_height, 1}};
    fg_settle(commands);
    fg_vkCmdCopyBufferToImage(commands, fg.text, image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &area);
}

static Slot *fg_begin(void) {
    Slot *slot = &fg.slots[fg.slot];
    return fg_vkWaitForFences(fg.device, 1, &slot->fence, VK_TRUE, 1000000000ull) ? NULL : slot;
}
static VkCommandBuffer fg_open(Slot *slot) {
    VkCommandBufferBeginInfo begin = {.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO, .flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT};
    fg.slot = (fg.slot + 1) % FG_SLOTS;
    fg_vkResetFences(fg.device, 1, &slot->fence);
    fg_vkBeginCommandBuffer(slot->commands, &begin);
    return slot->commands;
}
static VkResult fg_send(Slot *slot, uint32_t waits, const VkSemaphore *wait, VkSemaphore done) {
    VkPipelineStageFlags stages[8];
    for (int i = 0; i < 8; i++) stages[i] = VK_PIPELINE_STAGE_ALL_COMMANDS_BIT;
    VkSubmitInfo submit = {.sType = VK_STRUCTURE_TYPE_SUBMIT_INFO, .waitSemaphoreCount = waits, .pWaitSemaphores = wait, .pWaitDstStageMask = stages, .commandBufferCount = 1,
        .pCommandBuffers = &slot->commands, .signalSemaphoreCount = 1, .pSignalSemaphores = &done};
    fg_vkEndCommandBuffer(slot->commands);
    return real_vkQueueSubmit(fg.queue, 1, &submit, slot->fence);
}

/** Mostra o quadro verdadeiro que esperava. Com 0, a janela ainda não tem imagem livre: tenta de novo daqui a pouco. */
static int fg_show(void) {
    uint32_t image;
    Slot *slot = fg_begin();
    if (!slot) { fg.pending = 0; return 1; }
    VkResult got = real_vkAcquireNextImageKHR(fg.device, fg.chain, 0, slot->acquired, VK_NULL_HANDLE, &image);
    if (got == VK_NOT_READY || got == VK_TIMEOUT) return 0;
    fg.pending = 0;
    if (got != VK_SUCCESS && got != VK_SUBOPTIMAL_KHR) return 1; // a janela mudou: o jogo cuida disso no próximo quadro
    VkCommandBuffer commands = fg_open(slot);
    fg_barrier(commands, fg.window[image], VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL);
    fg_copy(commands, fg.frame[fg.current].image, VK_IMAGE_LAYOUT_GENERAL, fg.window[image], VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL);
    fg_count(commands, fg.window[image]);
    fg_barrier(commands, fg.window[image], VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_PRESENT_SRC_KHR);
    if (fg_send(slot, 1, &slot->acquired, fg.done[image])) { fg.broken = 1; return 1; }
    VkPresentInfoKHR info = {.sType = VK_STRUCTURE_TYPE_PRESENT_INFO_KHR, .waitSemaphoreCount = 1, .pWaitSemaphores = &fg.done[image], .swapchainCount = 1, .pSwapchains = &fg.chain, .pImageIndices = &image};
    if (real_vkQueuePresentKHR(fg.queue, &info) >= 0) fg.shown++;
    return 1;
}

static DWORD WINAPI fg_loop(void *unused) {
    (void)unused;
    HANDLE timer = CreateWaitableTimerExW(NULL, NULL, 2 /* CREATE_WAITABLE_TIMER_HIGH_RESOLUTION */, TIMER_ALL_ACCESS);
    if (!timer) timer = CreateWaitableTimerW(NULL, FALSE, NULL);
    for (;;) {
        EnterCriticalSection(&fg.lock);
        double left = fg.pending ? fg.due - fg_now() : 0;
        if (fg.pending && left <= 0.05) {
            if (fg_show()) left = 0;
            else if (left < -fg.period) { fg.pending = 0; fg.missed++; } // sem lugar para ele: passa a vez
            else left = 0.4;
        }
        int waiting = fg.pending;
        LeaveCriticalSection(&fg.lock);
        if (!waiting) { WaitForSingleObject(fg.wake, INFINITE); continue; }
        LARGE_INTEGER time = {.QuadPart = -(LONGLONG)(max(left, 0.1) * 10000.0)};
        SetWaitableTimer(timer, &time, 0, NULL, NULL, FALSE);
        WaitForSingleObject(timer, 100);
    }
    return 0;
}

/** Vale a pena agora? Só se a tela mostra os dois quadros, com uma folga para não ligar e desligar. */
static int fg_useful(double interval) {
    static int on;
    static double checked;
    double now = fg_now();
    if (now - checked > 1000) {
        DEVMODEW mode = {.dmSize = sizeof mode};
        MONITORINFOEXW monitor;
        monitor.cbSize = sizeof monitor;
        checked = now;
        fg.refresh = GetMonitorInfoW(MonitorFromWindow(main_window, MONITOR_DEFAULTTOPRIMARY), (MONITORINFO *)&monitor) && EnumDisplaySettingsW(monitor.szDevice, ENUM_CURRENT_SETTINGS, &mode) && mode.dmDisplayFrequency > 1
            ? mode.dmDisplayFrequency : 60;
    }
    fg.period = fg.period ? fg.period * 0.9 + interval * 0.1 : interval;
    return on = fg.period * fg.refresh / 1000.0 > (on ? 1.6 : 1.8);
}

/** Manda para a tela a imagem do jogo, depois do que a ponte fez nela. */
static VkResult fg_deliver(Slot *slot, VkQueue queue, const VkPresentInfoKHR *info) {
    VkSemaphore *done = &fg.done[info->pImageIndices[0]];
    VkResult sent = fg_send(slot, info->waitSemaphoreCount, info->pWaitSemaphores, *done);
    if (sent) { fg.broken = 1; return sent; }
    VkPresentInfoKHR shown = *info;
    shown.waitSemaphoreCount = 1;
    shown.pWaitSemaphores = done;
    return real_vkQueuePresentKHR(queue, &shown);
}

/** O jogo entrega um quadro. */
static VkResult fg_present(VkQueue queue, const VkPresentInfoKHR *info) {
    uint32_t image = info->pImageIndices[0];
    double now = fg_now(), interval = now - fg.last;
    if (fg.pending && !fg_show()) { fg.pending = 0; fg.missed++; }
    fg.last = now;
    fg.given++;
    fg.shown++;
    if (interval > FG_BREAK_MS) { fg.previous = 0; fg.period = 0; }
    int useful = interval <= FG_BREAK_MS && fg_useful(interval);
    Slot *slot = (useful || fg.counter) && queue == fg.queue && info->waitSemaphoreCount <= 8 && image < FG_MAX ? fg_begin() : NULL;
    if (!slot) { fg.previous = 0; return real_vkQueuePresentKHR(queue, info); }

    VkCommandBuffer commands = fg_open(slot);
    if (!useful) { // o jogo já alcança a tela: só o contador
        fg.previous = 0;
        fg_barrier(commands, fg.window[image], VK_IMAGE_LAYOUT_PRESENT_SRC_KHR, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL);
        fg_count(commands, fg.window[image]);
        fg_barrier(commands, fg.window[image], VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_PRESENT_SRC_KHR);
        return fg_deliver(slot, queue, info);
    }
    if (fg.fresh) {
        Picture *list = &fg.frame[0]; // frame, luma, moves e middle ficam em seguida
        for (int i = 0; i < 2 + 2 * FG_LEVELS + FG_LEVELS + 1 + 1; i++) fg_barrier(commands, list[i].image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_GENERAL);
        fg.fresh = 0;
    }
    fg.current = !fg.current;
    const VkDescriptorSet *set = fg.set[fg.current];
    const Picture *luma = fg.luma[fg.current];
    int draw = fg.previous;
    fg_barrier(commands, fg.window[image], VK_IMAGE_LAYOUT_PRESENT_SRC_KHR, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL);
    fg_settle(commands);
    fg_copy(commands, fg.window[image], VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, fg.frame[fg.current].image, VK_IMAGE_LAYOUT_GENERAL);
    fg_settle(commands);
    fg_run(commands, LUMA, *set++, &luma[0], 0, 0);
    for (int i = 1; i < FG_LEVELS; i++) fg_run(commands, DOWN, *set++, &luma[i], 0, 0);
    if (draw) {
        VkImageSubresourceLayers layer = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1};
        VkOffset3D corner = {(int32_t)fg.width, (int32_t)fg.height, 1};
        VkImageBlit area = {layer, {{0, 0, 0}, corner}, layer, {{0, 0, 0}, corner}};
        for (int i = FG_LEVELS - 1; i >= 0; i--) fg_run(commands, MATCH, *set++, &fg.moves[i], i == FG_LEVELS - 1 ? 4 : i ? 2 : 1, i == FG_LEVELS - 1);
        fg_run(commands, SMOOTH, *set++, &fg.moves[FG_LEVELS], 0, 0);
        fg_run(commands, WARP, *set++, &fg.middle, 0, 0);
        fg_barrier(commands, fg.window[image], VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL);
        fg_vkCmdBlitImage(commands, fg.middle.image, VK_IMAGE_LAYOUT_GENERAL, fg.window[image], VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &area, VK_FILTER_NEAREST);
    } else fg_barrier(commands, fg.window[image], VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL);
    fg_count(commands, fg.window[image]);
    fg_barrier(commands, fg.window[image], VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_PRESENT_SRC_KHR);
    fg.previous = 1;
    VkResult result = fg_deliver(slot, queue, info);
    if (draw && (result == VK_SUCCESS || result == VK_SUBOPTIMAL_KHR)) {
        fg.pending = 1;
        fg.drawn++;
        fg.due = now + fg.period / 2;
        SetEvent(fg.wake);
    }
    return result;
}

// ---------- Funções trocadas no programa ----------
static VkResult VKAPI_CALL fg_vkCreateDevice(VkPhysicalDevice physical, const VkDeviceCreateInfo *info, const VkAllocationCallbacks *own, VkDevice *device) {
    VkResult result = real_vkCreateDevice(physical, info, own, device);
    if (!result) { fg.physical = physical; fg.device = *device; fg.made = 0; }
    return result;
}
static void VKAPI_CALL fg_vkGetDeviceQueue(VkDevice device, uint32_t family, uint32_t index, VkQueue *queue) {
    real_vkGetDeviceQueue(device, family, index, queue);
    if (device == fg.device) { fg.queue = *queue; fg.family = family; }
}
static VkResult VKAPI_CALL fg_vkCreateSwapchainKHR(VkDevice device, const VkSwapchainCreateInfoKHR *info, const VkAllocationCallbacks *own, VkSwapchainKHR *chain) {
    VkSwapchainCreateInfoKHR more = *info;
    uint32_t count = FG_MAX;
    const VkImageUsageFlags needed = VK_IMAGE_USAGE_TRANSFER_SRC_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT;
    EnterCriticalSection(&fg.lock);
    if (fg.ready) fg_drop();
    fg_read();
    int use = fg.wanted && !fg.broken && device == fg.device && fg.queue && (info->imageUsage & needed) == needed;
    if (use) more.minImageCount = min(info->minImageCount + 2, FG_MAX); // uma para o quadro do meio e uma de folga
    VkResult result = real_vkCreateSwapchainKHR(device, &more, own, chain);
    if (result && use) { use = 0; result = real_vkCreateSwapchainKHR(device, info, own, chain); }
    if (!result && use) {
        fg.chain = *chain;
        fg.format = info->imageFormat;
        fg.width = info->imageExtent.width;
        fg.height = info->imageExtent.height;
        fg.fresh = 1;
        fg.last = fg.period = 0;
        if (fg_make() && !fg_vkGetSwapchainImagesKHR(device, *chain, &count, fg.window) && fg_size(info->imageFormat)) {
            if (!fg.thread) { fg.wake = CreateEventW(NULL, FALSE, FALSE, NULL); fg.thread = CreateThread(NULL, 0, fg_loop, NULL, 0, NULL); SetThreadPriority(fg.thread, THREAD_PRIORITY_HIGHEST); }
            fg.ready = 1;
        } else { fg_drop(); fg.broken = 1; }
    }
    if (fg.wanted && !fg.ready) fg.broken = 1; // sem insistir a cada quadro
    tell("frames %d", fg.ready);
    LeaveCriticalSection(&fg.lock);
    return result;
}
/** Esperar por uma imagem segurando a trava impediria o quadro que vai liberá-la: tenta aos poucos. */
static VkResult VKAPI_CALL fg_vkAcquireNextImageKHR(VkDevice device, VkSwapchainKHR chain, uint64_t timeout, VkSemaphore semaphore, VkFence fence, uint32_t *image) {
    if (!fg.ready || chain != fg.chain) return real_vkAcquireNextImageKHR(device, chain, timeout, semaphore, fence, image);
    for (double end = timeout > 10000000000ull ? 1e300 : fg_now() + (double)timeout / 1e6;;) {
        EnterCriticalSection(&fg.lock);
        VkResult result = real_vkAcquireNextImageKHR(device, chain, 0, semaphore, fence, image);
        LeaveCriticalSection(&fg.lock);
        if (result != VK_NOT_READY && result != VK_TIMEOUT) return result;
        if (fg_now() >= end) return timeout ? VK_TIMEOUT : VK_NOT_READY;
        Sleep(1);
    }
}
#define FG_LOCKED(call) VkResult result; int locked = fg.ready; if (locked) EnterCriticalSection(&fg.lock); result = call; if (locked) LeaveCriticalSection(&fg.lock); return result
static VkResult VKAPI_CALL fg_vkQueueSubmit(VkQueue queue, uint32_t count, const VkSubmitInfo *list, VkFence fence) { FG_LOCKED(real_vkQueueSubmit(queue, count, list, fence)); }
static VkResult VKAPI_CALL fg_vkQueueSubmit2(VkQueue queue, uint32_t count, const VkSubmitInfo2 *list, VkFence fence) { FG_LOCKED(real_vkQueueSubmit2(queue, count, list, fence)); }
static VkResult VKAPI_CALL fg_vkQueueWaitIdle(VkQueue queue) { FG_LOCKED(real_vkQueueWaitIdle(queue)); }
static VkResult VKAPI_CALL fg_vkDeviceWaitIdle(VkDevice device) {
    if (fg.ready) { EnterCriticalSection(&fg.lock); fg.pending = 0; VkResult result = real_vkDeviceWaitIdle(device); LeaveCriticalSection(&fg.lock); return result; }
    return real_vkDeviceWaitIdle(device);
}
static PFN_vkVoidFunction VKAPI_CALL fg_vkGetDeviceProcAddr(VkDevice device, const char *name) {
    PFN_vkVoidFunction found = real_vkGetDeviceProcAddr(device, name);
#define FG_SWAP(wanted, target) if (found && !strcmp(name, wanted)) { real_##target = (PFN_##target)(void *)found; return (PFN_vkVoidFunction)(void *)fg_##target; }
    FG_SWAP("vkQueueSubmit2", vkQueueSubmit2)
    FG_SWAP("vkQueueSubmit2KHR", vkQueueSubmit2)
    FG_SWAP("vkQueueSubmit", vkQueueSubmit)
    return found;
}
static VkResult VKAPI_CALL fg_vkQueuePresentKHR(VkQueue queue, const VkPresentInfoKHR *info) {
    wait_paused();
    if (info->swapchainCount != 1 || !fg.ready || info->pSwapchains[0] != fg.chain) {
        // Ligado no menu com o jogo aberto: o programa refaz a janela, e a ponte entra na nova.
        VkResult plain = real_vkQueuePresentKHR(queue, info);
        return fg.wanted && !fg.ready && !fg.broken && !plain ? VK_SUBOPTIMAL_KHR : plain;
    }
    EnterCriticalSection(&fg.lock);
    VkResult result = fg_present(queue, info);
    int leave = !fg.wanted || fg.broken;
    LeaveCriticalSection(&fg.lock);
    return leave && !result ? VK_SUBOPTIMAL_KHR : result;
}

static void fg_install(void) {
    InitializeCriticalSection(&fg.lock);
    fg_read();
    real_vkQueuePresentKHR = (PFN_vkQueuePresentKHR)hook_import("vkQueuePresentKHR", (void *)fg_vkQueuePresentKHR);
#define FG_HOOK(name) real_##name = (PFN_##name)hook_import(#name, (void *)fg_##name)
    FG_HOOK(vkCreateDevice);
    FG_HOOK(vkGetDeviceQueue);
    FG_HOOK(vkAcquireNextImageKHR);
    FG_HOOK(vkQueueSubmit);
    FG_HOOK(vkQueueWaitIdle);
    FG_HOOK(vkDeviceWaitIdle);
    FG_HOOK(vkGetDeviceProcAddr);
    // Só com tudo no lugar: sem uma delas, a trava não protegeria nada.
    if (real_vkCreateDevice && real_vkGetDeviceQueue && real_vkAcquireNextImageKHR && real_vkQueueSubmit && real_vkDeviceWaitIdle && real_vkGetDeviceProcAddr) FG_HOOK(vkCreateSwapchainKHR);
    else fg.broken = 1;
}
