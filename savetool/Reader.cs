using System.Buffers.Binary;
using System.Numerics;
using PKHeX.Core;

static class Reader
{
    public const int Party = -1;

    /** Lê o arquivo mesmo com o jogo aberto, que o mantém em uso. */
    public static byte[] ReadShared(string file)
    {
        using var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        var data = new byte[stream.Length];
        stream.ReadExactly(data);
        return data;
    }

    /** Save aberto, ou null se o arquivo não tem um jogo salvo. */
    public static SaveFile? Open(string file)
    {
        if (!File.Exists(file)) return null;
        var save = SaveUtil.GetSaveFile(ReadShared(file), file);
        // Um save recém-criado pode passar pela detecção sem ter treinador.
        return save is null || string.IsNullOrWhiteSpace(save.OT) ? null : save;
    }

    public static object Read(string file, bool boxes)
    {
        try
        {
            if (Bank.Is(file)) return new Bank(file).View();
            var save = Open(file);
            if (save is null) return new Failure("NO_SAVE", file);
            var party = Enumerable.Range(0, save.PartyCount).Select(i => Describe(save.GetPartySlotAtIndex(i), i, boxes)).OfType<Mon>().ToArray();
            var stored = Enumerable.Range(0, save.BoxCount).Select(box => new BoxInfo(
                save is IBoxDetailNameRead named ? named.GetBoxName(box) : $"Box {box + 1}", save.BoxSlotCount,
                save.GetBoxData(box).Select((pk, i) => Describe(pk, i, boxes)).OfType<Mon>().ToArray())).ToArray();
            return new Card(file, save.Generation, save.Version.ToString(), save.OT, save.DisplayTID.ToString(save.Generation >= 7 ? "D6" : "D5"),
                $"{save.PlayedHours}:{save.PlayedMinutes:00}", save.Money, Badges(save), save.CaughtCount, save.SeenCount,
                party, stored.Sum(box => box.Mons.Length), save.CurrentBox, Champions(save), boxes ? stored : null);
        }
        catch (Exception error)
        {
            Console.Error.WriteLine($"{file}: {error}");
            return new Failure("NO_SAVE", file);
        }
    }

    public static Mon? Describe(PKM pk, int index, bool details = false)
    {
        if (pk.Species == 0) return null;
        var strings = GameInfo.Strings;
        var name = strings.Species[pk.Species];
        var mon = new Mon(index, pk.Species, name, pk.IsEgg ? name : pk.Nickname, pk.CurrentLevel, pk.IsShiny, pk.IsEgg, ItemName(pk), pk.OriginalTrainerName);
        if (!details || pk.IsEgg) return mon;
        return mon with
        {
            Nature = pk.Format > 2 ? strings.Natures[(int)pk.Nature] : null,
            Ability = pk.Format > 2 && pk.Ability > 0 ? strings.Ability[pk.Ability] : null,
            Moves = Enumerable.Range(0, 4).Select(pk.GetMove).Where(move => move > 0).Select(move => strings.Move[move]).ToArray(),
            Gender = pk.Format == 1 ? 2 : pk.Gender,
            Types = Dex.Types(pk.PersonalInfo, pk.Format),
        };
    }

    static string? ItemName(PKM pk)
    {
        if (pk.Format < 2 || pk.HeldItem <= 0) return null;
        var items = GameInfo.Strings.GetItemStrings(pk.Context);
        return pk.HeldItem < items.Length ? items[pk.HeldItem] : null;
    }

    public static int? Badges(SaveFile save) => save switch
    {
        SAV1 s => BitOperations.PopCount((uint)s.Badges),
        SAV2 s => BitOperations.PopCount((uint)s.Badges),
        SAV3 s => BitOperations.PopCount((uint)s.Badges),
        SAV4HGSS s => BitOperations.PopCount((uint)s.Badges) + BitOperations.PopCount((uint)s.Badges16),
        SAV4 s => BitOperations.PopCount((uint)s.Badges),
        SAV5 s => BitOperations.PopCount((uint)s.Misc.Badges),
        SAV6 s => BitOperations.PopCount((uint)s.Badges),
        _ => null, // Alola não tem insígnias
    };

    /** Entrada mais recente do Hall da Fama; equipe vazia quando o save só diz que a Liga foi vencida. */
    static Champion? Champions(SaveFile save)
    {
        try
        {
            switch (save)
            {
                case SAV1 { HallOfFameCount: > 0 } s:
                {
                    var hall = s.HallOfFame;
                    var last = Math.Min((int)s.HallOfFameCount, (int)HallOfFameReader1.TeamCount) - 1;
                    return new Champion(s.HallOfFameCount, Enumerable.Range(0, hall.GetTeamMemberCount(last)).Select(i =>
                    {
                        var member = hall.GetEntity(last, i);
                        return Winner(i, member.Species, member.Nickname, member.Level);
                    }).ToArray());
                }
                case SAV2 { Japanese: false, Korean: false } s: return Johto(s);
                case SAV3 s:
                {
                    if (!s.GetEventFlag(s switch { SAV3E => 0x864, SAV3FRLG => 0x82C, _ => 0x804 })) return null;
                    var last = HallFame3Entry.GetEntries(s).LastOrDefault(entry => entry.Team[0].Species != 0);
                    return new Champion((int)Math.Min(999, s.GetRecord(10)), last?.Team.Where(p => p.Species is > 0 and <= 386)
                        .Select((p, i) => Winner(i, p.Species, p.Nickname, p.Level, p.IsShiny)).ToArray() ?? []);
                }
                case SAV4 s: return (s.ProgressFlags & 1) != 0 || s.SecondsToFame > 0 ? Sinnoh(s) ?? new Champion(null, []) : null;
                case SAV5 s:
                {
                    var wins = s.Records.GetRecord16(71 - Record5.Record32);
                    if (wins > 0) return new Champion(wins, []);
                    // Unova só libera a Pokédex Nacional depois da batalha final (N e Ghetsis) e dos créditos.
                    return s.Zukan.IsNationalDexUnlocked ? new Champion(null, [], s is SAV5BW) : null;
                }
                case SAV6 { SecondsToFame: > 0 } s: return Kalos(s) ?? new Champion(null, []);
                case SAV7 s:
                {
                    // Alola só guarda as espécies; o nível 0 não aparece na tela.
                    var team = Enumerable.Range(6, 6).Select(i => s.EventWork.Fame.GetEntry(i)).Where(species => species > 0).ToArray();
                    return team.Length == 0 && s.SecondsToFame == 0 ? null
                        : new Champion(null, team.Select((species, i) => Winner(i, species, GameInfo.Strings.Species[species], 0)).ToArray());
                }
                default: return null;
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine($"campeões: {error.Message}");
            return null;
        }
    }

    /** Diamond a SoulSilver: bloco próprio, com uma cópia em cada metade do save; vale a gravada por último. */
    static Champion? Sinnoh(SAV4 save)
    {
        const int Size = 0x3000, Half = 0x40000;
        var start = save is SAV4HGSS ? 0x23000 : 0x20000;
        var block = new[] { start, start + Half }.Where(at => at + Size <= save.Data.Length)
            .Select(at => new Dendou4(save.Data.Slice(at, Size).ToArray(), save.Language))
            .Where(entry => entry is { IsValid: true, ClearCount: > 0 }).MaxBy(entry => entry.Revision);
        if (block is null) return null;
        var record = block[(int)((block.IndexNextOverwrite + Dendou4.MaxRecords - 1) % Dendou4.MaxRecords)];
        var team = new List<Mon>();
        for (var i = 0; i < Dendou4Record.Count; i++)
        {
            var member = record[i];
            if (member.Species is 0 or > 493) continue;
            team.Add(Winner(i, member.Species, member.Nickname, member.Level));
        }
        return team.Count == 0 ? null : new Champion((int)Math.Min(block.ClearCount, 9999), team.ToArray());
    }

    static Champion? Kalos(SAV6 save)
    {
        var hall = (save as SAV6XY)?.HallOfFame ?? (save as SAV6AO)?.HallOfFame;
        if (hall is null) return null;
        var next = (int)hall.GetInsertIndex(out var clears);
        var team = new List<Mon>();
        for (var i = 0; i < 6 && next > 0; i++)
        {
            var member = new HallFame6Entity(hall.GetEntity(next - 1, i), save.Language);
            if (member.Species is > 0 and <= 721) team.Add(Winner(i, member.Species, member.Nickname, (int)member.Level, member.IsShiny));
        }
        return team.Count == 0 ? null : new Champion((int)clears, team.ToArray());
    }

    // sHallOfFame (pret): vitórias, seis de 16 bytes (espécie, ID, DVs, nível, apelido) e terminador; a mais recente vem primeiro.
    static Champion? Johto(SAV2 save)
    {
        var entry = save.Data.Slice(save.Version == GameVersion.C ? 0x32C0 : 0x321A, 98);
        if (entry[0] is 0 or 0xFF) return null;
        var team = new List<Mon>();
        for (var i = 0; i < 6; i++)
        {
            var member = entry.Slice(1 + i * 16, 16);
            if (member[0] is 0 or > 251 || member[5] is 0 or > 100) break;
            var probe = new PK2(false) { Species = member[0], DV16 = BinaryPrimitives.ReadUInt16BigEndian(member[3..]) };
            team.Add(Winner(i, member[0], StringConverter2.GetString(member.Slice(6, 10), (int)LanguageID.English), member[5], probe.IsShiny));
        }
        return team.Count == 0 ? null : new Champion(entry[0], team.ToArray());
    }

    static Mon Winner(int index, ushort species, string nickname, int level, bool shiny = false) =>
        new(index, species, GameInfo.Strings.Species[species], nickname, level, shiny, false, null, "");
}
