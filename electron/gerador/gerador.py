"""Divide entre os núcleos do processador a etapa mais lenta do preparo dos jogos de Switch.

O motor traduz o código do jogo com um programa próprio (lasgen), que usa um núcleo só. Este arquivo roda dentro do Python que
vem com ele e usa o código dele, sem mudar nada: só a função que escreve cada trecho passa a ser feita por vários processos.
O código gerado faz o mesmo, com três diferenças: as funções gigantes saem primeiro, porque são as que mais demoram a compilar e
antes seguravam o fim do preparo; as maiores delas dispensam o otimizador (HUGE_BYTES); e o simulador começa limpo em cada tabela de saltos (no lasgen ele guarda sobras de outras
funções, que viram destinos falsos e nunca usados). Se algo não for como o esperado, quem chama usa o lasgen original.

No motor de Legends: Arceus o tradutor é uma versão mais antiga do mesmo programa, em arquivos .py soltos (gen/gen.py).

    gerador.py <pasta do lasgen, ou do motor de Arceus> <argumentos do lasgen…>
"""
import _struct as struct
import marshal
import os
import sys
import zlib

HOME = sys.argv[1]
LOOSE = os.path.join(HOME, 'gen', 'gen.py')
LOOSE = LOOSE if os.path.exists(LOOSE) else None
WORKER = os.environ.get('GERADOR_TAREFA')  # este é um dos processos auxiliares
QUIET = 0x08000000 | 0x4000  # sem janela, e cedendo a vez para o que a pessoa estiver usando
BLOCK = 48 * 1024  # bytes de código do jogo por tarefa
GIANT_BYTES = 1000 * 4  # a partir de mil instruções, o motor já trata a função como gigante
# Com tabelas de saltos, a partir daqui o otimizador do compilador leva de 9 a 16 minutos numa única função. Sem ele, 15 segundos;
# as duas que restavam assim em Scarlet pesam menos de 1% do tempo do jogo cada uma, pelas medições do próprio motor.
HUGE_BYTES = 4500 * 4
WORKER_BYTES = 4 * 1024 * 1024  # bytes de código do jogo que valem mais um processo


def embedded():
    """O arquivo do PyInstaller no fim do lasgen.exe: { nome: conteúdo }."""
    with open(os.path.join(HOME, 'lasgen.exe'), 'rb') as file:
        data = file.read()
    at = data.rfind(b'MEI\014\013\012\013\016')
    length, toc, toc_length = struct.unpack('!III', data[at + 8:at + 20])
    start = at + 88 - length
    entries, position = {}, start + toc
    while position < start + toc + toc_length:
        size, offset, packed, _, squeezed, kind = struct.unpack('!IIIIBc', data[position:position + 18])
        name = data[position + 18:position + size].rstrip(b'\0').decode()
        content = data[start + offset:start + offset + packed]
        entries[name] = (kind, zlib.decompress(content) if squeezed else content)
        position += size
    return entries


class Library:
    """Os módulos guardados no PYZ do lasgen."""
    def __init__(self, data):
        self.data = data
        self.names = dict(marshal.loads(data[struct.unpack('!I', data[8:12])[0]:]))

    def find_spec(self, name, path=None, target=None):
        entry = self.names.get(name)
        if not entry:
            return None
        package = entry[0] in (1, 3)
        spec = type(sys.__spec__)(name, self, origin=os.path.join(HOME, '_internal', *name.split('.')) + ('/__init__.py' if package else '.py'), is_package=package)
        spec.has_location = True
        if package:
            spec.submodule_search_locations = [os.path.join(HOME, '_internal', *name.split('.'))]
        return spec

    def create_module(self, spec):
        return None

    def exec_module(self, module):
        kind, offset, length = self.names[module.__name__]
        if kind != 3:  # 3: pacote sem código próprio
            exec(marshal.loads(zlib.decompress(self.data[offset:offset + length])), module.__dict__)

    def get_resource_reader(self, name):
        return Resources(name)


class Resources:
    """Os arquivos que acompanham um pacote (a biblioteca do unicorn)."""
    def __init__(self, name):
        self.name = name

    def files(self):
        from pathlib import Path
        return Path(HOME, '_internal', *self.name.split('.'))


if LOOSE:
    python = os.path.join(HOME, 'python')
    sys.path[:] = [os.path.join(python, 'python312.zip'), python, os.path.join(python, 'Lib', 'site-packages'), os.path.dirname(LOOSE)]
    os.add_dll_directory(python)
else:
    entries = embedded()
    sys.path[:] = [os.path.join(HOME, '_internal', 'base_library.zip'), os.path.join(HOME, '_internal')]
    os.add_dll_directory(os.path.join(HOME, '_internal'))
    sys.frozen, sys._MEIPASS = True, os.path.join(HOME, '_internal')
    sys.meta_path.insert(0, Library(next(content for name, (kind, content) in entries.items() if name.lower().endswith('.pyz'))))
    sys.modules.setdefault('struct', struct)
import pickle  # estes vêm do próprio lasgen, por isso só agora
import subprocess
import threading
gen = type(sys)('__main__')
gen.__file__ = LOOSE or os.path.join(HOME, '_internal', 'gen.py')


def load():
    """Executa o arquivo principal do lasgen sem começar o trabalho dele."""
    if LOOSE:
        with open(LOOSE, encoding='utf-8') as file:
            code = compile(file.read(), LOOSE, 'exec')
    else:
        code = marshal.loads(entries['gen'][1])
    gen.__name__ = 'gen'
    sys.modules['gen'] = gen
    exec(code, gen.__dict__)
    if not all(hasattr(gen, name) for name in ('Module', 'main', 'struct')) or not all(hasattr(gen.Module, name) for name in ('scan', 'emit_function', 'boundaries', 'emu')):
        raise RuntimeError('lasgen diferente do esperado')


def write(stream, value):
    data = pickle.dumps(value, pickle.HIGHEST_PROTOCOL)
    stream.write(struct.pack('<Q', len(data)) + data)
    stream.flush()


def read(stream):
    head = stream.read(8)
    if len(head) < 8:
        raise EOFError
    return pickle.loads(stream.read(struct.unpack('<Q', head)[0]))


class Words:
    """No lugar do struct do lasgen: a lista de instruções do jogo fica como está na memória, em vez de virar milhões de números soltos."""
    def __getattr__(self, name):
        return getattr(struct, name)

    def unpack(self, layout, data):
        return memoryview(data).cast('I') if layout.endswith('I') and len(data) > 1 << 20 else struct.unpack(layout, data)


def clean_simulator():
    """Cada simulação parte do mesmo estado: sem isto, o resultado dependeria de quais funções o processo leu antes."""
    original, blank = gen.Module.emu, bytes(0x100000)
    changed = set()  # o que a simulação anterior gravou por cima do jogo

    def clean(module):  # o lasgen pede o simulador uma vez por tabela de saltos
        first = module.mu is None
        simulator = original(module)
        image = module.nso.image
        if first:
            simulator.hook_add(gen.uc.UC_HOOK_MEM_WRITE, lambda _, kind, address, size, *rest: changed.add((address, size)),
                               begin=module.base, end=module.base + len(image) - 1)
        for address, size in changed:
            simulator.mem_write(address, bytes(image[address - module.base:address - module.base + size]))
        changed.clear()
        simulator.mem_write(gen.SCRATCH_MEM, blank)
        for register in (gen.A.UC_ARM64_REG_X29, gen.A.UC_ARM64_REG_X30):
            simulator.reg_write(register, gen.SCRATCH_MEM + 0x80000)
        simulator.reg_write(gen.A.UC_ARM64_REG_NZCV, 0)
        return simulator
    gen.Module.emu = clean


def work():
    """Processo auxiliar: prepara o módulo como o lasgen e faz as tarefas que chegam."""
    emit = gen.Module.emit_function
    source, answers = sys.stdin.buffer, os.fdopen(os.dup(1), 'wb')
    os.dup2(2, 1)

    def serve(module):
        while True:
            names, block = read(source)
            if block is None:
                os._exit(0)
            module.stats.clear()
            done = []
            for item in block:
                if names is None:
                    done.append(module.scan(*item))
                else:
                    module._refs = set()
                    lines = emit(module, *item[:4], names, *item[4:])
                    if not LOOSE and item[1] - item[0] >= HUGE_BYTES and item[3]:
                        lines[0] = '__attribute__((optnone, noinline))\n' + lines[0]
                    done.append((lines, module._refs))
                module.cache.clear()
            write(answers, (done, dict(module.stats)))
    gen.Module.boundaries = serve
    gen.main()


class Pool:
    """Os processos auxiliares. each() entrega as respostas na ordem das tarefas."""
    def __init__(self, count):
        self.count = count
        self.changed = threading.Condition()
        self.tasks, self.results, self.error = [], {}, None
        self.next = self.wanted = 0
        for _ in range(count):
            threading.Thread(target=self.run, daemon=True).start()

    def run(self):
        process = None
        try:
            process = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                       env={**os.environ, 'GERADOR_TAREFA': '1'}, creationflags=QUIET)
            while True:
                with self.changed:
                    # Sem este limite, os trechos prontos à espera da vez encheriam a memória.
                    self.changed.wait_for(lambda: self.next < len(self.tasks) and self.next < self.wanted + self.count * 6)
                    number, self.next = self.next, self.next + 1
                    task = self.tasks[number]
                    self.tasks[number] = None
                write(process.stdin, task)
                answer = read(process.stdout)
                with self.changed:
                    self.results[number] = answer
                    self.changed.notify_all()
        except BaseException as error:
            if process:
                process.kill()
            with self.changed:
                self.error = error
                self.changed.notify_all()

    def each(self, names, blocks):
        with self.changed:
            first = self.wanted = len(self.tasks)
            self.tasks += [(names, block) for block in blocks]
            self.changed.notify_all()
        for number in range(first, first + len(blocks)):
            with self.changed:
                self.changed.wait_for(lambda: number in self.results or self.error)
                if self.error:
                    raise RuntimeError(f'auxiliar: {self.error!r}')
                answer = self.results.pop(number)
                self.wanted = number + 1
                self.changed.notify_all()
            yield answer


def split(items):
    """Junta as funções em tarefas de tamanho parecido; cada item começa por (início, fim)."""
    blocks, size = [[]], 0
    for item in items:
        if size >= BLOCK:
            blocks.append([])
            size = 0
        blocks[-1].append(item)
        size += item[1] - item[0]
    return blocks


def share(most):
    """Processo principal: tudo é do lasgen, menos ler e escrever cada função, que vem pronto dos auxiliares."""
    scan, emit = gen.Module.scan, gen.Module.emit_function
    pool, scanned, pieces = None, {}, None

    def scan_shared(module, entry, end):
        nonlocal pool
        found = scanned.pop((entry, end), None)
        if found:
            return found
        frame = sys._getframe(1).f_locals
        order, known = frame['order'], frame['scanned']
        if not known:  # a primeira volta, que passa por todas as funções
            count = min(most, (module.hi - module.lo) // WORKER_BYTES)
            if count > 1:
                pool = Pool(count)
                blocks = split(list(zip(order, [*order[1:], module.hi])))
                for block, (results, stats) in zip(blocks, pool.each(None, blocks)):
                    scanned.update(zip(block, results))
                    module.stats.update(stats)
                return scanned.pop((entry, end))
        return scan(module, entry, end)

    def written(names, order, entries, aliases):
        items = [(entry, *entries[entry]) for entry in order]
        if aliases is not None:  # Arceus: as entradas no meio de uma função, que o gen.py escreve junto dela
            items = [(entry, end, labels | set(aliases.get(entry, ())), tables, aliases.get(entry)) for entry, end, labels, tables in items]
            if not names:
                giants = sorted((item for item in items[1:] if item[1] - item[0] >= GIANT_BYTES), key=lambda item: item[0] - item[1])
                items[1:] = giants + [item for item in items[1:] if item[1] - item[0] < GIANT_BYTES]
                order[:] = [item[0] for item in items]  # ele já pediu a primeira, e segue a lista daí
        elif not names:  # com nomes, o arquivo declara os das funções pedidas: a ordem tem de ser a do lasgen
            giants = sorted((item for item in items if item[1] - item[0] >= GIANT_BYTES), key=lambda item: item[0] - item[1])
            items = giants + [item for item in items if item[1] - item[0] < GIANT_BYTES]
        blocks = split(items)
        for block, (results, _) in zip(blocks, pool.each(names, blocks)):
            yield from results

    def emit_shared(module, entry, end, labels, tables, names, *interior):
        nonlocal pieces
        if not pool:
            return emit(module, entry, end, labels, tables, names, *interior)
        if pieces is None:
            module.cache.clear()
            frame = sys._getframe(1).f_locals
            pieces = written(names, frame['order'], frame['entries'], frame['aliases'] if interior else None)
        lines, module._refs = next(pieces)
        return lines
    gen.Module.scan, gen.Module.emit_function = scan_shared, emit_shared
    gen.main()


arguments = sys.argv[2:]
if arguments and arguments[0].endswith('.py'):  # o motor de Arceus pode indicar o arquivo que abriria
    del arguments[0]
# Cada auxiliar é este mesmo programa, com os mesmos argumentos.
command = [os.environ['GERADOR_PROGRAMA'], *arguments] if os.environ.get('GERADOR_PROGRAMA') else [sys.executable, *sys.argv]
sys.argv = [LOOSE or os.path.join(HOME, 'lasgen.exe'), *arguments]
load()
gen.struct = Words()
clean_simulator()
if WORKER:
    work()
else:
    share(int(os.environ.get('GERADOR_PARTES') or max(1, (os.cpu_count() or 2) // 2)))
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)  # os auxiliares ainda esperam tarefas; sem o principal, eles acabam sozinhos
