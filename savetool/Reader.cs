using System.Buffers.Binary;
using System.Numerics;
using System.Text.RegularExpressions;
using PKHeX.Core;

static partial class Reader
{
    /** "Victory Road (B/W)": a biblioteca marca de que jogo é o lugar; na ficha não faz falta. */
    [GeneratedRegex(@"\s\([^)]*/[^)]*\)$")] private static partial Regex VersionNote();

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
            var stored = Boxes(save, boxes);
            return new Card(file, save.Generation, save.Version.ToString(), save.OT, save.DisplayTID.ToString(save.Generation >= 7 ? "D6" : "D5"),
                $"{save.PlayedHours}:{save.PlayedMinutes:00}", save.Money, Badges(save), save.CaughtCount, save.SeenCount,
                party, stored.Sum(box => box.Mons.Length), save is SAV7b ? 0 : save.CurrentBox, Champions(save), boxes ? stored : null, global::Boxes.NameMax(save), save.MaxMoney);
        }
        catch (Exception error)
        {
            Console.Error.WriteLine($"{file}: {error}");
            return new Failure("NO_SAVE", file);
        }
    }

    /** Caixas do save. As do Let's Go saem como uma só, corrida, como o jogo a mostra; o Mover desfaz a conta. */
    public static BoxInfo[] Boxes(SaveFile save, bool details) => save is SAV7b
        ? [new BoxInfo("Pokémon Box", save.BoxCount * save.BoxSlotCount, save.BoxData.Select((pk, i) => Describe(pk, i, details)).OfType<Mon>().ToArray())]
        : Enumerable.Range(0, save.BoxCount).Select(box => new BoxInfo(BoxName(save, box), save.BoxSlotCount,
            save.GetBoxData(box).Select((pk, i) => Describe(pk, i, details)).OfType<Mon>().ToArray())).ToArray();

    public static Mon? Describe(PKM pk, int index, bool details = false)
    {
        if (pk.Species == 0) return null;
        var strings = GameInfo.Strings;
        var name = strings.Species[pk.Species];
        var mon = new Mon(index, pk.Species, name, pk.IsEgg ? name : pk.Nickname, pk.CurrentLevel, pk.IsShiny, pk.IsEgg, ItemName(pk), pk.OriginalTrainerName,
            Form: pk.IsEgg ? null : Form(pk.Species, pk.Form, pk.Gender, pk.Format));
        if (!details || pk.IsEgg) return mon;
        return mon with
        {
            Nature = pk.Format > 2 ? strings.Natures[(int)Editor.Nature(pk)] : null,
            Ability = pk.Format > 2 && pk.Ability > 0 ? strings.Ability[pk.Ability] : null,
            Moves = Enumerable.Range(0, 4).Select(pk.GetMove)
                .Select((move, i) => new MoveSlot(strings.Move[move], MoveInfo.GetType(move, pk.Context), Pp(pk, i).Now, pk.GetMovePP(move, Pp(pk, i).Ups), move))
                .Where(move => move.Id > 0 && move.MaxPp > 0).ToArray(), // no Legends: Z-A, a vaga sem golpe também tem PP
            Gender = pk.Format == 1 ? 2 : pk.Gender,
            Types = Dex.Types(pk.PersonalInfo, pk.Format),
            Sheet = Sheet(pk),
        };
    }

    /** Forma que escolhe o ícone, com a numeração dos jogos atuais; "f" é a fêmea nas espécies em que ela é outro desenho. */
    static string? Form(ushort species, int form, int gender, int format) => (Species)species switch
    {
        Species.Unfezant or Species.Frillish or Species.Jellicent => gender == 1 ? "f" : null,
        Species.Pyroar when form == 0 && gender == 1 => "f",
        Species.Pikachu when format == 6 => null, // as fantasias de Omega Ruby usam os números dos bonés
        Species.Arceus when format == 4 => (form > 9 ? form - 1 : form == 9 ? 0 : form).ToString(), // a 4ª geração tinha o tipo ???
        Species.Raticate or Species.Marowak when format == 7 && form == 2 => "1", // totem de Alola
        Species.Zygarde when form is 2 or 3 => form == 2 ? "1" : null, // os mesmos 10% e 50%, com outra habilidade
        Species.Ogerpon => (form % 4).ToString(), // as terastalizadas vêm depois das quatro máscaras
        _ => form.ToString(),
    };

    static (int Now, int Ups) Pp(PKM pk, int slot) => slot switch
    {
        0 => (pk.Move1_PP, pk.Move1_PPUps), 1 => (pk.Move2_PP, pk.Move2_PPUps), 2 => (pk.Move3_PP, pk.Move3_PPUps), _ => (pk.Move4_PP, pk.Move4_PPUps),
    };

    /** Atributo que a natureza aumenta e o que ela reduz, na ordem da ficha; null nas neutras. */
    public static int? Raised(int nature) => nature is >= 0 and < 25 && nature / 5 != nature % 5 ? NatureStats[nature / 5] : null;
    public static int? Lowered(int nature) => nature is >= 0 and < 25 && nature / 5 != nature % 5 ? NatureStats[nature % 5] : null;

    /** O treino, como a ficha o mostra. */
    public static int[] Trained(PKM pk) => Sheet(pk).Evs;

    // Ordem das naturezas (Ataque, Defesa, Velocidade, Atq. Esp., Def. Esp.) na ordem da ficha.
    static readonly int[] NatureStats = [1, 2, 5, 3, 4];

    static Sheet Sheet(PKM pk)
    {
        var strings = GameInfo.Strings;
        // Na caixa os atributos não ficam gravados: são calculados.
        int[] stats;
        if (pk.Stat_HPMax > 0) stats = [pk.Stat_HPMax, pk.Stat_ATK, pk.Stat_DEF, pk.Stat_SPA, pk.Stat_SPD, pk.Stat_SPE];
        else { var made = pk.GetStats(pk.PersonalInfo); stats = [made[0], made[1], made[2], made[4], made[5], made[3]]; }
        int[] ivs = [pk.IV_HP, pk.IV_ATK, pk.IV_DEF, pk.IV_SPA, pk.IV_SPD, pk.IV_SPE];
        var (evKind, evs) = pk switch
        {
            PB7 b => ("AV", new int[] { b.AV_HP, b.AV_ATK, b.AV_DEF, b.AV_SPA, b.AV_SPD, b.AV_SPE }),
            PA8 a => ("EL", [a.GV_HP, a.GV_ATK, a.GV_DEF, a.GV_SPA, a.GV_SPD, a.GV_SPE]),
            _ => ("EV", [pk.EV_HP, pk.EV_ATK, pk.EV_DEF, pk.EV_SPA, pk.EV_SPD, pk.EV_SPE]),
        };
        if (pk.Format == 1) (stats, ivs, evs) = (OneSpecial(stats), OneSpecial(ivs), OneSpecial(evs));
        var nature = pk.Format > 2 ? (int)Editor.Nature(pk) : -1; // a que vale nos atributos
        var growth = pk.PersonalInfo.EXPGrowth;
        var level = pk.CurrentLevel;
        var place = pk.Format > 1 && pk.MetLocation > 0 ? GameInfo.GetLocationName(false, pk.MetLocation, pk.Format, pk.Generation, pk.Version) : null;
        var trait = pk.Format > 3 && pk.Characteristic is >= 0 and var id && id < strings.characteristics.Length ? id : (int?)null;
        return new Sheet(stats, Raised(nature), Lowered(nature),
            pk.EXP, Experience.GetEXP(level, growth), level < 100 ? Experience.GetEXP((byte)(level + 1), growth) : 0,
            pk.DisplayTID.ToString(pk.Generation >= 7 ? "D6" : "D5"), pk.Format > 2 ? pk.Ability : 0,
            pk.Format > 2 && pk.Ball > 0 && pk.Ball < strings.balllist.Length ? strings.balllist[pk.Ball] : null,
            pk.Format > 3 ? pk.MetDate?.ToString("yyyy-MM-dd") : null, string.IsNullOrWhiteSpace(place) || place.StartsWith('(') ? null : VersionNote().Replace(place, ""),
            pk.Format > 1 ? pk.MetLevel : 0, pk.Format > 2 && pk.WasEgg, trait, trait is { } at ? strings.characteristics[at] : null,
            pk.Format, ivs, pk.MaxIV, evs, evKind, OriginGame(pk), pk.Language, pk.Format > 1 ? pk.CurrentFriendship : null,
            pk.Format is > 1 and < 8 && pk is not PB7 ? pk.HPType + 1 : null, pk is ITeraType tera ? (int)tera.TeraType : null,
            pk.Format > 2 ? RibbonInfo.GetRibbonInfo(pk).Sum(ribbon => ribbon.HasRibbon ? 1 : ribbon.RibbonCount) : 0,
            pk.Format > 2 && pk.FatefulEncounter, pk is IAlpha { IsAlpha: true });
    }

    static int[] OneSpecial(int[] six) => [six[0], six[1], six[2], six[3], six[5]];

    /** Jogo em que o Pokémon foi encontrado. A 1ª e a 2ª geração não o anotam. */
    static string? OriginGame(PKM pk)
    {
        var games = GameInfo.Strings.gamelist;
        return pk.Format > 2 && (int)pk.Version is > 0 and var id && id < games.Length && !string.IsNullOrWhiteSpace(games[id]) ? games[id] : null;
    }

    static string? ItemName(PKM pk)
    {
        if (pk.Format < 2 || pk.HeldItem <= 0) return null;
        var items = GameInfo.Strings.GetItemStrings(pk.Context);
        return pk.HeldItem < items.Length ? items[pk.HeldItem] : null;
    }

    /** Sword, Shield e Legends: Arceus deixam em branco o nome da caixa que ninguém renomeou. */
    public static string BoxName(SaveFile save, int box) =>
        save is IBoxDetailNameRead named && named.GetBoxName(box) is { Length: > 0 } name ? name : $"Box {box + 1}";

    public static int? Badges(SaveFile save) => save switch
    {
        SAV8SWSH s => BitOperations.PopCount((uint)s.Badges),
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
                    // Alola só guarda as espécies: nível e aparência são os de hoje, se o Pokémon ainda estiver no save.
                    var team = Enumerable.Range(6, 6).Select(i => s.EventWork.Fame.GetEntry(i)).Where(species => species > 0).ToArray();
                    if (team.Length == 0 && s.SecondsToFame == 0) return null;
                    var owned = Owned(s).OrderByDescending(pk => pk is IRibbonSetCommon7 { RibbonChampionAlola: true }).ThenByDescending(pk => pk.CurrentLevel).ToList();
                    return new Champion(null, team.Select((species, i) =>
                    {
                        if (owned.Find(pk => pk.Species == species) is not { } today) return Winner(i, species, GameInfo.Strings.Species[species], 0);
                        owned.Remove(today);
                        return Describe(today, i)!;
                    }).ToArray(), Note: "today");
                }
                // Os jogos de Switch não guardam a equipe; quem venceu a Liga carrega a fita de Campeão da região.
                case SAV7b s: return s.EventWork.GetFlag(EventVarType.System, 0) ? new Champion(null, []) : null; // FSYS_GAME_CLEAR
                case SAV8SWSH s: return s.Records.GetRecord(14) is > 0 and var fame // hall_of_fame
                    ? Ribboned(s, fame, pk => pk is IRibbonSetCommon8 { RibbonChampionGalar: true }) : null;
                case SAV8BS s:
                {
                    var entries = s.Records.GetRecord(1); // DENDOU_CNT
                    if (entries == 0 && !s.FlagWork.GetSystemFlag(5)) return null; // SYS_FLAG_GAME_CLEAR
                    // A 4ª geração dava a mesma fita: só conta quem é destes jogos.
                    return Ribboned(s, entries > 0 ? entries : null, pk => pk.Version is GameVersion.BD or GameVersion.SP && pk is IRibbonSetCommon4 { RibbonChampionSinnoh: true });
                }
                case SAV9SV s:
                {
                    var champion = Ribboned(s, null, pk => pk is IRibbonSetCommon9 { RibbonChampionPaldea: true });
                    // O final de Paldea só abre depois da Liga.
                    return champion.Team.Length > 0 || On(s, PaldeaCleared) ? champion : null;
                }
                // Hisui e Lumiose não têm Liga: vale a história terminada, pelo que só aparece depois dos créditos.
                case SAV8LA s: return Forces.Any(key => On(s, key)) ? new Champion(null, [], Story: true) : null;
                case SAV9ZA s: return s.Accessor.TryGetBlock(InfiniteRoyalePoints, out var points) && points.GetValue() is uint and > 0 ? new Champion(null, [], Story: true) : null;
                default: return null;
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine($"campeões: {error.Message}");
            return null;
        }
    }

    // Blocos dos saves de Switch, com o nome que têm na PKHeX.
    const uint PaldeaCleared = 0x92CE2CF6; // KGameClearPaldea
    const uint InfiniteRoyalePoints = 0x1D7EE369; // KTicketPointsZARoyaleInfinite
    // KEnableSpawner e KDisableSpawner de Tornadus, Thundurus, Landorus e Enamorus
    static readonly uint[] Forces = [0x07D8EC38, 0x136D3D88, 0xE079071B, 0x3AA64045, 0xC8AA3D69, 0x79E259CD, 0xD613F320, 0xE50F4B4E];

    static bool On(ISCBlockArray save, uint key) => save.Accessor.TryGetBlock(key, out var block) && block.Type == SCTypeCode.Bool2;

    /** Equipe e caixas, sem ovos nem espaços vazios. */
    static IEnumerable<PKM> Owned(SaveFile save) => save.PartyData.Concat(Enumerable.Range(0, save.BoxCount).SelectMany(save.GetBoxData))
        .Where(pk => pk.Species > 0 && !pk.IsEgg).DistinctBy(pk => (pk.EncryptionConstant, pk.PID, pk.Species));

    static Champion Ribboned(SaveFile save, int? wins, Func<PKM, bool> champion) =>
        new(wins, Owned(save).Where(pk => pk.OriginalTrainerName == save.OT && champion(pk)).Take(6).Select((pk, i) => Describe(pk, i)!).ToArray(), Note: "ribbon");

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
            team.Add(Winner(i, member.Species, member.Nickname, member.Level, form: Form(member.Species, member.Form, 2, 4)));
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
            if (member.Species is > 0 and <= 721) team.Add(Winner(i, member.Species, member.Nickname, (int)member.Level, member.IsShiny, Form(member.Species, (int)member.Form, (int)member.Gender, 6)));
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

    static Mon Winner(int index, ushort species, string nickname, int level, bool shiny = false, string? form = null) =>
        new(index, species, GameInfo.Strings.Species[species], nickname, level, shiny, false, null, "", Form: form);
}
