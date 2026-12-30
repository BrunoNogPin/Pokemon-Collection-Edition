// Lê saves (card, campeões, caixas), move e adapta Pokémon, cuida das caixas do launcher e monta a Pokédex.
// Um pedido JSON na entrada, uma resposta JSON na saída; com --serve, um por linha.
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using PKHeX.Core;

Console.InputEncoding = Console.OutputEncoding = new UTF8Encoding(false);
if (args is ["--serve"])
{
    // Um pedido por linha, até o launcher fechar: abrir o programa a cada pedido custa mais do que atendê-lo.
    while (Console.In.ReadLine() is { } line) { Console.Out.Write(Answer(line) + "\n"); Console.Out.Flush(); }
    return;
}
Console.Out.Write(Answer(Console.In.ReadToEnd()));

static string Answer(string text)
{
    object response;
    try
    {
        var request = JsonSerializer.Deserialize(text, Json.Default.Request)!;
        // A biblioteca não tem os nomes em português: valem os em inglês, que são os que os jogos mostram.
        GameInfo.CurrentLanguage = Array.IndexOf(["ja", "es"], request.Language) >= 0 ? request.Language! : "en";
        GameInfo.Strings = GameInfo.GetStrings(GameInfo.CurrentLanguage);
        // Primeiro o caminho dos jogos oficiais; o que eles não permitem passa pelo Adapter.
        EntityConverter.AllowIncompatibleConversion = EntityCompatibilitySetting.DisallowIncompatible;
        response = request.Command switch
        {
            "read" => (request.Files ?? []).Select(file => Reader.Read(file, request.Boxes)).ToArray(),
            "move" => Mover.Move(request.From ?? [], request.To!, request.Confirmed, request.Copy),
            "rename" => Boxes.Rename(request.To!, request.Name ?? ""),
            "release" => Boxes.Release(request.From ?? []),
            "sort" => Boxes.Sort(request.To!.File, request.To.Box, request.Kind ?? ""),
            "dex" => Dex.Overview(request.Files ?? [], request.Bank, request.Versions ?? []),
            "guide" => Dex.Guide(request.Versions ?? [], request.Species),
            "companion" => Companion.Read(request.Files![0], request.Game ?? "", request.Memory, request.Rom, request.All),
            "give" => Items.Give(request.Files![0], request.Game ?? "", request.Memory, request.Rom, request.Items ?? [], request.Patch),
            "edit" => Editor.Edit(request.To!, request.Draft, request.Changes ?? [], request.Game, request.Trainer),
            "choices" => Editor.Choices(request.To!, request.Draft, request.Kind ?? "", request.Game, request.Trainer),
            "trade" => Trades.Do(request.Kind ?? "", request.To, request.Data, request.Context, request.Confirmed),
            "keep" => Editor.Keep(request.To!, request.Draft!),
            _ => new Failure("BAD_REQUEST"),
        };
    }
    catch (Exception error)
    {
        Console.Error.WriteLine(error);
        response = new Failure("UNEXPECTED");
    }
    return JsonSerializer.Serialize(response, response.GetType(), Json.Default);
}

/** Box -1 é a equipe; Index -1, no destino, é a primeira vaga. */
record Slot(string File, int Box, int Index, ushort Species = 0);
record Request(string Command, string? Language, string[]? Files, bool Boxes, Slot[]? From, Slot? To, bool Confirmed, string? Bank, string[]? Versions, ushort Species, string? Game = null, string? Memory = null, string? Rom = null, bool All = false, Wanted[]? Items = null, string? Patch = null,
    string? Draft = null, Change[]? Changes = null, string? Kind = null, string? Trainer = null, bool Copy = false, string? Name = null, string? Data = null, string? Context = null);
record Failure(string Error, string? Detail = null) { public bool Ok => false; }
record Mon(int Index, ushort Species, string Name, string Nickname, int Level, bool Shiny, bool Egg, string? Item, string Trainer,
    string? Nature = null, string? Ability = null, MoveSlot[]? Moves = null, int Gender = 2, int[]? Types = null,
    int? Hp = null, int? MaxHp = null, string? Status = null, Sheet? Sheet = null, string? Form = null);
record MoveSlot(string Name, int Type, int Pp, int MaxPp, int Id);
/**
 * Resto da ficha. Stats: PS, Ataque, Defesa, Atq. Esp., Def. Esp. e Velocidade (na 1ª geração, um só Especial).
 * Ivs e Evs seguem a mesma ordem; EvKind é o nome do esforço no jogo (EV, AV no Let's Go, EL no Arceus).
 * Game: jogo em que foi encontrado. Tera e HiddenPower são tipos. Format: geração em que ele está guardado.
 * Up e Down: atributo que a natureza aumenta e reduz. ExpNext é 0 no nível máximo. Trait: frase de personalidade.
 */
record Sheet(int[] Stats, int? Up, int? Down, uint Exp, uint ExpLevel, uint ExpNext, string TrainerId, int AbilityId, string? Ball,
    string? MetDate, string? MetPlace, int MetLevel, bool Hatched, int? Trait, string? TraitText,
    int Format, int[] Ivs, int IvMax, int[] Evs, string EvKind, string? Game, int Language, int? Friendship, int? HiddenPower, int? Tera, int Ribbons, bool Event, bool Alpha);
/** Named: caixa do launcher que ganhou nome (as outras mostram só o número). */
record BoxInfo(string Name, int Size, Mon[] Mons, bool Named = false);
/**
 * Story: a história foi concluída, sem a Liga (Unova termina antes dela; Hisui e Lumiose não têm uma).
 * Note: de onde veio a equipe quando o save não a guarda inteira: "today" é o nível de hoje, "ribbon" é quem tem a fita de Campeão.
 */
record Champion(int? Wins, Mon[] Team, bool Story = false, string? Note = null);
record Card(string File, int Generation, string Version, string Trainer, string TrainerId, string PlayTime, uint Money,
    int? Badges, int Caught, int Seen, Mon[] Party, int Stored, int CurrentBox, Champion? Champion, BoxInfo[]? Boxes, int NameMax = 0, int MaxMoney = 0) { public bool Ok => true; }
/** NameMax: letras que cabem no nome de uma caixa; 0 se não dá para mudar. */
record BankView(BoxInfo[] Boxes, int Stored, int NameMax = 0) { public bool Ok => true; }
record Warning(string Code, string? Detail = null, string? Pokemon = null);
record Placed(string Name, int Box, int Index);
/** Asking: nada foi gravado; a troca muda alguém e precisa de confirmação. Cards e Bank trazem os arquivos já atualizados. */
record Moved(Placed[] Placed, string? Swapped, bool Adapted, Warning[] Warnings, bool Asking = false, Card[]? Cards = null, BankView? Bank = null) { public bool Ok => true; }
/** Id 0: item que não pode ser mudado. Max: o mais que o jogo deixa ter dele. */
record BagItem(string Name, int Count, int Id = 0, int Max = 0);
record Pouch(string Type, BagItem[] Items);
/** Quantidade desejada de um item da mochila. */
record Wanted(string Type, int Id, int Count);
/** Given: quantos itens mudaram; Full: não couberam. Live: foi para a memória do jogo aberto, e não para o save. */
record Given(int Changed, int Full, bool Live) { public bool Ok => true; }
/** Live: lido da memória do jogo aberto; senão, do último save. */
/** Playing: o jogo já passou da tela de título (na memória, o jogador está num lugar). */
record CompanionView(bool Live, bool Playing, string Trainer, uint Money, int MaxMoney, int? Badges, string? Location, Mon[] Party, Pouch[] Bag, BoxInfo[] Boxes, ushort[] Caught, ushort[] Seen) { public bool Ok => true; }
/** Uma forma e os jogos em que ela existe (posições da lista pedida). */
record DexForm(byte Form, string Name, int[] Types, int[] Stats, int Height, int Weight, List<int> In);
record DexName(ushort Species, string Name, int[] Types, int Height, int Weight, int[] Stats);
/** OldTypes: por geração, só quem tinha outros tipos nela. */
record DexView(DexName[] Species, ushort[] Registered, Dictionary<string, ushort[]> Caught, Dictionary<string, ushort[]> Seen, Dictionary<int, Dictionary<ushort, int[]>> OldTypes, Dictionary<ushort, DexForm[]> Forms) { public bool Ok => true; }
record Evolution(ushort Species, string Name, string Method, int Level, string? Item);
record Place(string Location, int Min, int Max, string Method);
record LevelMove(int Level, string Move);
record Entry(string Version, ushort Species, string Name, int[] Types, string[] TypeNames, int[] Stats, Evolution[] Evolutions, Evolution? From, Place[] Places, LevelMove[] Moves, DexForm[]? Forms = null);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(Request))]
[JsonSerializable(typeof(object[]))]
[JsonSerializable(typeof(Failure))]
[JsonSerializable(typeof(Card))]
[JsonSerializable(typeof(BankView))]
[JsonSerializable(typeof(Moved))]
[JsonSerializable(typeof(Traded))]
[JsonSerializable(typeof(DexView))]
[JsonSerializable(typeof(Entry[]))]
[JsonSerializable(typeof(CompanionView))]
[JsonSerializable(typeof(Given))]
[JsonSerializable(typeof(BankFile))]
[JsonSerializable(typeof(Edited))]
[JsonSerializable(typeof(Listed))]
partial class Json : JsonSerializerContext;
