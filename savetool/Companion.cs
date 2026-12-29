using System.Buffers.Binary;
using PKHeX.Core;

/** Painel do menu de pausa: equipe, mochila, local e caixas, do jogo aberto (memória) ou do último save. */
static class Companion
{
    /** all: a mochila traz também os itens que ainda faltam, com 0. */
    public static object Read(string file, string game, string? memory, string? rom, bool all)
    {
        if (Load(file, out var data) is not { } stored) return new Failure("NO_SAVE", file);
        var current = Live(stored, data, file, game, memory, rom);
        var (save, live, place) = (current?.Save ?? stored, current is not null, current is not null ? current.Place : Try(() => Stored(stored, data, game, rom)));

        var version = Version(game);
        var location = place is > 0 || (place == 0 && save.Generation == 3) ? GameInfo.GetLocationName(false, (ushort)place, (byte)save.Generation, (byte)save.Generation, version) : null;
        var party = Enumerable.Range(0, save.PartyCount).Select(index =>
        {
            var pk = save.GetPartySlotAtIndex(index);
            return Reader.Describe(pk, index, true) is { } mon ? mon with { Hp = pk.Stat_HPCurrent, MaxHp = pk.Stat_HPMax, Status = Condition(pk.Status_Condition) } : null;
        }).OfType<Mon>().ToArray();
        var boxes = Reader.Boxes(save, true).Where(box => box.Mons.Length > 0).ToArray();
        ushort[] Species(Func<ushort, bool> has) => Enumerable.Range(1, save.MaxSpeciesID).Select(id => (ushort)id).Where(has).ToArray();
        return new CompanionView(live, live && place is not null, save.OT, save.Money, save.MaxMoney, Reader.Badges(save), string.IsNullOrWhiteSpace(location) || location.StartsWith('(') ? null : location,
            party, Items.Pouches(save, version, all), boxes, Species(save.GetCaught), Species(save.GetSeen));
    }

    public static SaveFile? Load(string file, out byte[] data)
    {
        data = File.Exists(file) ? Reader.ReadShared(file) : [];
        var stored = data.Length == 0 ? null : SaveUtil.GetSaveFile(data.ToArray(), file);
        return stored is null || string.IsNullOrWhiteSpace(stored.OT) ? null : stored;
    }

    /** O save como está na memória do jogo aberto, ou null. */
    public static Current? Live(SaveFile stored, byte[] data, string file, string game, string? memory, string? rom)
    {
        var ram = memory is not null && File.Exists(memory) ? File.ReadAllBytes(memory) : [];
        try { return Overlay(stored, data, file, game, ram, rom) is { } current && Sane(current.Save, stored) ? current : null; }
        catch (Exception error) { Console.Error.WriteLine($"companion: {error}"); return null; }
    }

    static T? Try<T>(Func<T?> read) { try { return read(); } catch (Exception error) { Console.Error.WriteLine($"companion: {error.Message}"); return default; } }

    /** A memória é mesmo a deste save, já com o jogo carregado? */
    static bool Sane(SaveFile current, SaveFile stored) =>
        current.OT == stored.OT && current.PartyCount is > 0 and <= 6
        && Enumerable.Range(0, current.PartyCount).All(i => current.GetPartySlotAtIndex(i) is { } pk && pk.Species > 0 && pk.Species <= current.MaxSpeciesID && (pk.Format < 3 || pk.ChecksumValid));

    public static GameVersion Version(string game) => game switch
    {
        "red" => GameVersion.RD, "green" => GameVersion.GN, "blue" => GameVersion.BU, "yellow" => GameVersion.YW,
        "gold" => GameVersion.GD, "silver" => GameVersion.SI, "crystal" => GameVersion.C,
        "ruby" => GameVersion.R, "sapphire" => GameVersion.S, "emerald" => GameVersion.E, "firered" => GameVersion.FR, "leafgreen" => GameVersion.LG,
        "diamond" => GameVersion.D, "pearl" => GameVersion.P, "platinum" => GameVersion.Pt, "heartgold" => GameVersion.HG, "soulsilver" => GameVersion.SS,
        "black" => GameVersion.B, "white" => GameVersion.W, "black2" => GameVersion.B2, "white2" => GameVersion.W2,
        "x" => GameVersion.X, "y" => GameVersion.Y, "omega-ruby" => GameVersion.OR, "alpha-sapphire" => GameVersion.AS,
        "sun" => GameVersion.SN, "moon" => GameVersion.MN, "ultra-sun" => GameVersion.US, "ultra-moon" => GameVersion.UM,
        _ => GameVersion.Any,
    };

    static string? Condition(int status) => status switch
    {
        0 => null,
        _ when (status & 7) != 0 => "sleep",
        _ when (status & 0x88) != 0 => "poison",
        _ when (status & 0x10) != 0 => "burn",
        _ when (status & 0x20) != 0 => "freeze",
        _ when (status & 0x40) != 0 => "paralysis",
        _ => null,
    };

    /** Trecho a gravar de volta na memória do jogo: área (na ordem em que a ponte as copiou), posição nela e bytes. */
    public record Patch(int Region, int Offset, byte[] Bytes);
    /** Changes: o que mudou no save, como trechos da memória; chamado depois de alterar Save. */
    public record Current(SaveFile Save, int? Place, Func<IEnumerable<Patch>> Changes);

    /** Trechos diferentes entre duas versões do mesmo bloco, que na memória começa em offset. */
    static IEnumerable<Patch> Differences(int region, int offset, byte[] before, ReadOnlyMemory<byte> after)
    {
        for (var at = 0; at < before.Length; at++)
        {
            if (before[at] == after.Span[at]) continue;
            var end = at + 1;
            while (end < before.Length && before[end] != after.Span[end]) end++;
            yield return new Patch(region, offset + at, after[at..end].ToArray());
            at = end;
        }
    }

    static Current? Overlay(SaveFile stored, byte[] data, string file, string game, byte[] ram, string? rom) => ram.Length == 0 ? null : stored switch
    {
        SAV1 or SAV2 => GameBoy(stored, data, file, game, ram, rom),
        SAV3 save => Advance(save, game, Regions(ram)),
        SAV4 save => Sinnoh(save, game, Regions(ram)),
        SAV5 save => Unova(save, game, Regions(ram), rom),
        _ => null,
    };

    static int? Stored(SaveFile save, byte[] data, string game, string? rom) => save switch
    {
        SAV1 or SAV2 => GameBoyPlace(data, game, rom),
        SAV5 s => UnovaPlace(rom, s.PlayerPosition.M),
        _ => null,
    };

    /** Áreas gravadas pela ponte: tamanho (4 bytes) e conteúdo. */
    static IEnumerable<Region> Regions(byte[] ram)
    {
        for (int at = 0, index = 0; at + 4 <= ram.Length; index++)
        {
            var size = BinaryPrimitives.ReadInt32LittleEndian(ram.AsSpan(at));
            if (size <= 0 || at + 4 + size > ram.Length) yield break;
            yield return new Region(index, ram.AsMemory(at + 4, size));
            at += 4 + size;
        }
    }
    record Region(int Index, ReadOnlyMemory<byte> Bytes);

    // ---- Game Boy: o save guarda cópias de trechos da memória (pokered, pokeyellow, pokegold e pokecrystal, da pret) ----
    record Copy(int Memory, int Saved, int Length);
    static Copy[] Copies(string game) => game switch
    {
        "red" or "blue" => [new(0xD158, 0x2598, 11), new(0xD2F7, 0x25A3, 0x789), new(0xD163, 0x2F2C, 0x194)],
        "yellow" => [new(0xD157, 0x2598, 11), new(0xD2F6, 0x25A3, 0x789), new(0xD162, 0x2F2C, 0x194)],
        "gold" or "silver" => [new(0xD1A1, 0x2009, 0xD60)],
        "crystal" => [new(0xD47B, 0x2009, 0xB7A)],
        _ => [],
    };

    /** A janela do launcher manda só a memória do jogo; a ponte, em tela larga, todas as áreas do tamanho dela. */
    static Current? GameBoy(SaveFile stored, byte[] data, string file, string game, byte[] ram, string? rom) =>
        (ram.Length is 0x2000 or 0x8000 ? [new Region(0, ram)] : Regions(ram))
            .Select(region => GameBoy(data, file, game, region, rom)).FirstOrDefault(current => current is not null && Sane(current.Save, stored));

    static Current? GameBoy(byte[] data, string file, string game, Region region, string? rom)
    {
        var copies = Copies(game);
        if (copies.Length == 0 || region.Bytes.Length < 0x2000) return null;
        var merged = data.ToArray();
        foreach (var copy in copies) region.Bytes.Span.Slice(copy.Memory - 0xC000, copy.Length).CopyTo(merged.AsSpan(copy.Saved));
        if (SaveUtil.GetSaveFile(merged, file) is not { } save) return null;
        var before = save.Write().ToArray();
        return new Current(save, Try(() => GameBoyPlace(merged, game, rom)), () =>
        {
            var after = save.Write();
            return copies.SelectMany(copy => Differences(region.Index, copy.Memory - 0xC000, before[copy.Saved..(copy.Saved + copy.Length)], after.Slice(copy.Saved, copy.Length))).ToArray();
        });
    }

    static int? GameBoyPlace(byte[] data, string game, string? rom)
    {
        int At(int address) => Copies(game).Where(copy => address >= copy.Memory && address < copy.Memory + copy.Length).Select(copy => (int)data[copy.Saved + address - copy.Memory]).First();
        switch (game)
        {
            case "red" or "blue": return KantoPlace(At(0xD35E), At(0xD365));
            case "yellow": return KantoPlace(At(0xD35D), At(0xD364));
            case "gold" or "silver" or "crystal":
            {
                if (rom is null) return null;
                var (group, map) = game == "crystal" ? (At(0xDCB5), At(0xDCB6)) : (At(0xDA00), At(0xDA01));
                using var stream = File.OpenRead(rom);
                // MapGroupPointers, no banco 0x25; cada mapa tem 9 bytes e o sexto é o lugar.
                var pointer = Bytes(stream, (game == "crystal" ? 0x94000 : 0x940ED) + (group - 1) * 2, 2);
                return Bytes(stream, 0x94000 + BinaryPrimitives.ReadUInt16LittleEndian(pointer) - 0x4000 + (map - 1) * 9 + 5, 1)[0];
            }
            default: return null;
        }
    }

    // Mapas de Kanto com nome próprio; os outros interiores valem pela cidade ou rota de onde se entrou.
    static readonly (int First, int Last, string Name)[] Dungeons =
    [
        (0x33, 0x33, "Viridian Forest"), (0x3B, 0x3D, "Mt. Moon"), (0x52, 0x52, "Rock Tunnel"), (0xE8, 0xE8, "Rock Tunnel"), (0x53, 0x53, "Power Plant"),
        (0x5F, 0x68, "S.S. Anne"), (0x6C, 0x6C, "Victory Road"), (0xC2, 0xC2, "Victory Road"), (0xC6, 0xC6, "Victory Road"), (0x8E, 0x94, "Pokémon Tower"),
        (0x9F, 0xA2, "Seafoam Islands"), (0xC0, 0xC0, "Seafoam Islands"), (0xA5, 0xA5, "Pokémon Mansion"), (0xD6, 0xD8, "Pokémon Mansion"),
        (0xC5, 0xC5, "Diglett’s Cave"), (0xC7, 0xCB, "Rocket Hideout"), (0xB5, 0xB5, "Silph Co."), (0xCF, 0xD5, "Silph Co."), (0xE9, 0xEB, "Silph Co."),
        (0xD9, 0xE1, "Safari Zone"), (0xE2, 0xE4, "Cerulean Cave"),
    ];

    /** Os locais de Kanto usam a numeração do FireRed: cidades a partir de 88 e rotas a partir de 101. */
    static int? KantoPlace(int map, int outside)
    {
        if (Dungeons.FirstOrDefault(entry => map >= entry.First && map <= entry.Last).Name is { } name)
        {
            var english = GameInfo.GetStrings("en");
            for (var id = 88; id < 256; id++)
                if (string.Equals(english.GetLocationName(false, (ushort)id, 3, 3, GameVersion.FR).Replace('\'', '’'), name, StringComparison.OrdinalIgnoreCase)) return id;
            return null;
        }
        if (map > 36) map = outside;
        return map switch { <= 10 => 88 + map, >= 12 and <= 36 => 101 + map - 12, _ => null };
    }

    // ---- GBA (pokeemerald, pokefirered e pokeruby, da pret) ----
    record AdvanceMap(uint Party, uint Count, uint Large, uint Small, bool Direct, uint Header);
    static AdvanceMap? AdvanceAddresses(string game) => game switch
    {
        "emerald" => new(0x020244EC, 0x020244E9, 0x03005D8C, 0x03005D90, false, 0x02037318),
        "firered" or "leafgreen" => new(0x02024284, 0x02024029, 0x03005008, 0x0300500C, false, 0x02036DFC),
        "ruby" or "sapphire" => new(0x03004360, 0x03004350, 0x02025734, 0x02024EA4, true, 0x0202E828),
        _ => null,
    };

    static Current? Advance(SAV3 stored, string game, IEnumerable<Region> regions)
    {
        if (AdvanceAddresses(game) is not { } map) return null;
        foreach (var (index, region) in regions)
        {
            if (region.Length < 0x48000) continue;
            int Offset(uint address) => (int)(address >> 24 == 2 ? address - 0x02000000 : address - 0x03000000 + 0x40000);
            ReadOnlySpan<byte> At(uint address, int length) => region.Span.Slice(Offset(address), length);
            uint Word(uint address) => BinaryPrimitives.ReadUInt32LittleEndian(At(address, 4));
            var (large, small) = map.Direct ? (map.Large, map.Small) : (Word(map.Large), Word(map.Small));
            var save = (SAV3)stored.Clone();
            if (large >> 24 != 2 || small >> 24 != 2 || large - 0x02000000 + save.Large.Length > 0x40000 || small - 0x02000000 + save.Small.Length > 0x40000) continue;
            if (!At(small, 7).SequenceEqual(stored.Small[..7])) continue;
            var count = At(map.Count, 1)[0];
            if (count is 0 or > 6) continue;
            At(large, save.Large.Length).CopyTo(save.Large);
            At(small, save.Small.Length).CopyTo(save.Small);
            save.PartyData = Enumerable.Range(0, count).Select(i => save.GetPartySlot(At(map.Party + (uint)i * 100, 100).ToArray())).ToList();
            // Na tela de título ainda não há mapa: o ponteiro do cabeçalho (que aponta para a ROM) está vazio.
            var (bigger, smaller) = (save.Large.ToArray(), save.Small.ToArray());
            return new Current(save, Word(map.Header) >> 24 == 8 ? At(map.Header + 0x14, 1)[0] : null,
                () => Differences(index, Offset(large), bigger, save.Large.ToArray()).Concat(Differences(index, Offset(small), smaller, save.Small.ToArray())));
        }
        return null;
    }

    // ---- DS: endereços do FullDex e do PokeDaisy (GPL-3.0). Sem ponteiro conhecido, o save é procurado pela marca da Pokédex ----
    record DualMap(uint Pointer, uint Body, int Party, int Dex, uint Field = 0, uint Avatar = 0, uint Location = 0, uint Headers = 0, uint System = 0);
    static DualMap? DualAddresses(string game) => game switch
    {
        "diamond" or "pearl" => new(0, 0, 0x90, 0x12DC),
        "platinum" => new(0x021C0794, 0x14, 0x98, 0x1328, 0x021C07DC, 0x3C, 0x1C, 0x020E601C),
        "heartgold" or "soulsilver" => new(0x021D2228, 0x10, 0x90, 0x12B8, 0x021D4158, 0x40, 0x20, 0x020F6BE0),
        "black" => new(0x020A7298, 0, 0x18E00, 0x21600, System: 0x02146248),
        "white" => new(0x020A72B8, 0, 0x18E00, 0x21600, System: 0x02146268),
        "black2" => new(0, 0, 0x18E00, 0x21400, System: 0x021410F4),
        "white2" => new(0, 0, 0x18E00, 0x21400, System: 0x02141134),
        _ => null,
    };

    sealed class Main(ReadOnlyMemory<byte> region)
    {
        public bool Has(uint address, int length) => address >= 0x02000000 && address - 0x02000000 + (long)length <= region.Length;
        public ReadOnlySpan<byte> At(uint address, int length) => region.Span.Slice((int)(address - 0x02000000), length);
        public uint Word(uint address) => Has(address, 4) ? BinaryPrimitives.ReadUInt32LittleEndian(At(address, 4)) : 0;

        /** Onde o save está na memória do jogo, ou 0. */
        public uint Save(DualMap map, bool unova)
        {
            bool Holds(uint at) => Word(at + (uint)map.Party) == 6 && Word(at + (uint)map.Party + 4) is > 0 and <= 6 && Word(at + (uint)map.Dex) == 0xBEEFCAFE;
            if (map.Pointer != 0)
            {
                var at = Word(map.Pointer);
                if (unova) at = Word(Word(at + 0x10) + 0x34);
                if (at != 0 && Holds(at + map.Body)) return at + map.Body;
            }
            for (var at = 0x02000000u; Has(at, map.Dex + 8); at += 4) if (Holds(at)) return at;
            return 0;
        }
    }

    static Current? Sinnoh(SAV4 stored, string game, IEnumerable<Region> regions)
    {
        if (DualAddresses(game) is not { } map) return null;
        foreach (var (index, region) in regions.OrderByDescending(region => region.Bytes.Length))
        {
            var main = new Main(region);
            var at = main.Save(map, false);
            var save = (SAV4)stored.Clone();
            if (at == 0 || !main.Has(at, save.General.Length)) continue;
            main.At(at, save.General.Length).CopyTo(save.General);
            int? place = null;
            if (map.Field != 0 && main.Word(main.Word(main.Word(map.Field) + map.Location)) is var zone and > 0 and < 1000) place = main.At(map.Headers + zone * 24 + 18, 1)[0];
            var before = save.General.ToArray();
            return new Current(save, place, () => Differences(index, (int)(at - 0x02000000), before, save.General.ToArray()));
        }
        return null;
    }

    static Current? Unova(SAV5 stored, string game, IEnumerable<Region> regions, string? rom)
    {
        const int size = 0x23E00; // todos os blocos do jogo, menos a tabela de verificação
        if (DualAddresses(game) is not { } map) return null;
        foreach (var (index, region) in regions.OrderByDescending(region => region.Bytes.Length))
        {
            var main = new Main(region);
            var at = main.Save(map, true);
            if (at == 0 || !main.Has(at, size)) continue;
            var save = (SAV5)stored.Clone();
            main.At(at, size).CopyTo(save.Data);
            var zone = main.Word(main.Word(main.Word(map.System) + 0x1C) + 0x114) & 0xFFFF;
            var before = save.Data[..size].ToArray();
            return new Current(save, Try(() => UnovaPlace(rom, zone is > 0 and < 2048 ? (int)zone : save.PlayerPosition.M)), () => Differences(index, (int)(at - 0x02000000), before, save.Data[..size].ToArray()));
        }
        return null;
    }

    /** a/0/1/2: 48 bytes por mapa; o nome do lugar está em 0x1A. */
    static int? UnovaPlace(string? rom, int zone)
    {
        if (rom is null || CartridgeFile(rom, "a", "0", "1", "2") is not { } narc) return null;
        // NARC: cabeçalho, BTAF (posições), BTNF (nomes) e GMIF (conteúdo). As zonas são o primeiro arquivo.
        var names = 0x10 + BinaryPrimitives.ReadInt32LittleEndian(narc.AsSpan(0x14));
        var content = names + BinaryPrimitives.ReadInt32LittleEndian(narc.AsSpan(names + 4)) + 8 + BinaryPrimitives.ReadInt32LittleEndian(narc.AsSpan(0x1C));
        return narc[content + zone * 48 + 0x1A];
    }

    static byte[] Bytes(Stream stream, long at, int length)
    {
        var bytes = new byte[length];
        stream.Position = at;
        stream.ReadExactly(bytes);
        return bytes;
    }

    /** Arquivo de dentro de um cartucho de DS. */
    static byte[]? CartridgeFile(string rom, params string[] path)
    {
        using var stream = File.OpenRead(rom);
        var header = Bytes(stream, 0x40, 16);
        int Header(int at) => BinaryPrimitives.ReadInt32LittleEndian(header.AsSpan(at));
        var names = Bytes(stream, Header(0), Header(4));
        var folder = 0xF000;
        foreach (var part in path)
        {
            var entry = (folder & 0xFFF) * 8;
            var at = BinaryPrimitives.ReadInt32LittleEndian(names.AsSpan(entry));
            int file = BinaryPrimitives.ReadUInt16LittleEndian(names.AsSpan(entry + 4)), found = -1;
            while (names[at] != 0)
            {
                var (length, isFolder) = (names[at] & 0x7F, names[at] > 0x7F);
                var name = System.Text.Encoding.ASCII.GetString(names, at + 1, length);
                at += 1 + length;
                if (isFolder) { if (name == part) found = BinaryPrimitives.ReadUInt16LittleEndian(names.AsSpan(at)); at += 2; }
                else if (name == part) { found = file; }
                else file++;
                if (found >= 0) break;
            }
            if (found < 0) return null;
            folder = found;
        }
        var range = Bytes(stream, Header(8) + folder * 8, 8);
        var start = BinaryPrimitives.ReadInt32LittleEndian(range);
        return Bytes(stream, start, BinaryPrimitives.ReadInt32LittleEndian(range.AsSpan(4)) - start);
    }
}
