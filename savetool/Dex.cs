using PKHeX.Core;

static class Dex
{
    /** Registro do launcher (caixas e capturas de todos os saves) e quem está capturado em cada save. */
    public static DexView Overview(string[] files, string? bank, string[] versions)
    {
        var strings = GameInfo.Strings;
        var species = Enumerable.Range(1, strings.Species.Count - 1).Where(id => !string.IsNullOrEmpty(strings.Species[id]))
            .Select(id => Summary((ushort)id, strings.Species[id])).ToArray();
        var caught = new Dictionary<string, ushort[]>();
        var seen = new Dictionary<string, ushort[]>();
        foreach (var file in files)
        {
            try
            {
                if (Reader.Open(file) is not { } save) continue;
                caught[file] = Enumerable.Range(1, save.MaxSpeciesID).Select(id => (ushort)id).Where(save.GetCaught).ToArray();
                seen[file] = Enumerable.Range(1, save.MaxSpeciesID).Select(id => (ushort)id).Where(save.GetSeen).ToArray();
            }
            catch (Exception error) { Console.Error.WriteLine($"{file}: {error.Message}"); }
        }
        // Quem já foi capturado fica registrado para sempre, mesmo que o save suma.
        var old = OldTypes(species);
        var forms = Forms(versions);
        if (bank is null) return new DexView(species, [], caught, seen, old, forms);
        var content = new Bank(bank);
        if (content.Register(caught.Values.SelectMany(list => list)))
        {
            File.WriteAllBytes(bank + ".tmp", content.Export());
            File.Move(bank + ".tmp", bank, true);
        }
        return new DexView(species, content.Content.Dex.ToArray(), caught, seen, old, forms);
    }

    /** Formas de quem tem mais de uma, do jogo mais novo para o mais antigo: os números são os atuais. */
    static Dictionary<ushort, DexForm[]> Forms(string[] versions, ushort only = 0)
    {
        var strings = GameInfo.Strings;
        var found = new Dictionary<ushort, List<DexForm>>();
        for (var game = versions.Length - 1; game >= 0; game--)
        {
            if (!Enum.TryParse<GameVersion>(versions[game], out var version) || version.Generation < 2) continue;
            var personal = GameData.GetPersonal(version);
            for (var species = Math.Max((ushort)1, only); species <= (only > 0 ? only : ushort.MaxValue) && species <= personal.MaxSpeciesID && species < strings.Species.Count; species++)
            {
                if (!personal.IsSpeciesInGame(species) || personal[species].FormCount < 2) continue;
                // As fantasias de Omega Ruby usam os números dos bonés, e a 4ª geração tinha o tipo ???.
                if (species == (int)Species.Pikachu && version.Generation == 6 || species == (int)Species.Arceus && version.Generation == 4) continue;
                var names = FormConverter.GetFormList(species, strings.Types, strings.forms, GameInfo.GenderSymbolASCII, version.Context);
                for (byte form = 0; form < personal[species].FormCount && form < names.Length; form++)
                {
                    if (!personal.IsPresentInGame(species, form)) continue;
                    var list = found.TryGetValue(species, out var known) ? known : found[species] = [];
                    if (list.Find(entry => entry.Form == form) is { } same) { same.In.Add(game); continue; }
                    var info = personal.GetFormEntry(species, form);
                    list.Add(new DexForm(form, names[form], Types(info, version.Generation), [info.HP, info.ATK, info.DEF, info.SPA, info.SPD, info.SPE], info.Height, info.Weight, [game]));
                }
            }
        }
        return found.Where(entry => entry.Value.Count > 1).ToDictionary(entry => entry.Key, entry => entry.Value.OrderBy(form => form.Form).ToArray());
    }

    static readonly GameVersion[] Newest = [GameVersion.SL, GameVersion.SW, GameVersion.PLA, GameVersion.ZA, GameVersion.US];

    /** Tipos, altura (cm), peso (100 g) e atributos atuais. */
    static DexName Summary(ushort species, string name)
    {
        foreach (var version in Newest)
        {
            var personal = GameData.GetPersonal(version);
            if (species > personal.MaxSpeciesID || !personal.IsSpeciesInGame(species)) continue;
            var info = personal[species];
            return new DexName(species, name, Types(info, 9), info.Height, info.Weight, [info.HP, info.ATK, info.DEF, info.SPA, info.SPD, info.SPE]);
        }
        return new DexName(species, name, [], 0, 0, []);
    }

    static Dictionary<int, Dictionary<ushort, int[]>> OldTypes(DexName[] species)
    {
        var result = new Dictionary<int, Dictionary<ushort, int[]>>();
        foreach (var version in new[] { GameVersion.RD, GameVersion.C, GameVersion.E, GameVersion.Pt, GameVersion.B2, GameVersion.OR, GameVersion.US })
        {
            var personal = GameData.GetPersonal(version);
            result[version.Generation] = species.Where(entry => entry.Species <= personal.MaxSpeciesID && personal.IsSpeciesInGame(entry.Species))
                .Select(entry => (entry.Species, entry.Types, Then: Types(personal[entry.Species], version.Generation)))
                .Where(entry => !entry.Types.SequenceEqual(entry.Then)).ToDictionary(entry => entry.Species, entry => entry.Then);
        }
        return result;
    }

    /** Tipos na numeração atual. A 1ª e a 2ª geração numeravam de outro jeito. */
    public static int[] Types(IPersonalType info, int format)
    {
        int Modern(int type) => format switch
        {
            <= 2 when type >= 20 => type - 11,
            <= 2 when type >= 7 => type - 1,
            _ => type,
        };
        return new[] { Modern(info.Type1), Modern(info.Type2) }.Distinct().ToArray();
    }

    public static Learnset Learnset(GameVersion version, ushort species, byte form)
    {
        if (!version.IsValidSavedVersion()) version = version.Generation switch { 1 => GameVersion.RD, 2 => GameVersion.GD, _ => version };
        return GameData.GetLearnSource(version).GetLearnset(species, form);
    }

    /** Fichas da Pokédex de cada jogo; species 0 traz todas. */
    public static Entry[] Guide(string[] versions, ushort species)
    {
        var entries = new List<Entry>();
        foreach (var name in versions)
        {
            if (!Enum.TryParse<GameVersion>(name, out var version)) continue;
            var personal = GameData.GetPersonal(version);
            var last = Math.Min((int)personal.MaxSpeciesID, GameInfo.Strings.Species.Count - 1);
            for (var id = species == 0 ? 1 : species; id <= (species == 0 ? last : Math.Min(species, last)); id++)
                if (personal.IsSpeciesInGame((ushort)id)) entries.Add(Describe(version, (ushort)id, personal[id]));
        }
        return entries.ToArray();
    }

    static Entry Describe(GameVersion version, ushort species, PersonalInfo info)
    {
        var strings = GameInfo.Strings;
        var context = version.Context;
        var tree = EvolutionTree.GetEvolutionTree(context);
        var types = Types(info, version.Generation);
        var learnset = Learnset(version, species, 0);
        var levels = learnset.GetAllLevels().ToArray();
        var moves = learnset.GetAllMoves().ToArray().Select((move, i) => new LevelMove(levels[i], strings.Move[move])).ToArray();
        Evolution Step(EvolutionMethod method, ushort other) => new(other, strings.Species[other], method.Method.ToString(), method.Level > 0 ? method.Level : method.Method.ToString().StartsWith("LevelUp") ? method.Argument : 0,
            method.Method.ToString().Contains("Item") && method.Argument > 0 ? ItemName(method.Argument, context) : null);
        var next = tree.Forward.GetForward(species, 0).ToArray().Where(method => method.Species != 0 && method.Species <= GameData.GetPersonal(version).MaxSpeciesID)
            .DistinctBy(method => (method.Species, method.Method)).Select(method => Step(method, method.Species)).ToArray();
        Evolution? from = null;
        for (ushort other = 1; other <= GameData.GetPersonal(version).MaxSpeciesID && from is null; other++)
            foreach (var method in tree.Forward.GetForward(other, 0).Span)
                if (method.Species == species) { from = Step(method, other); break; }
        return new Entry(version.ToString(), species, strings.Species[species], types, types.Select(type => strings.Types[type]).ToArray(),
            [info.HP, info.ATK, info.DEF, info.SPA, info.SPD, info.SPE], next, from, Places(version, species), moves, Forms([version.ToString()], species).GetValueOrDefault(species));
    }

    static string? ItemName(int item, EntityContext context)
    {
        var items = GameInfo.Strings.GetItemStrings(context);
        return item < items.Length ? items[item] : null;
    }

    /** Os jogos de Switch separam o mesmo encontro em muitos tipos; aqui ficam os que mudam o jeito de procurar. */
    static string SwitchMethod(string? type) => type switch
    {
        null => "Wild",
        _ when type.StartsWith("Surfing") => "Surf",
        "OnlyFishing" => "Rod",
        _ when type.StartsWith("MassOutbreak") => "Outbreak",
        "Distortion" => "Distortion",
        _ => "Wild",
    };

    static Place[] Places(GameVersion version, ushort species)
    {
        var pk = EntityBlank.GetBlank(version.Context);
        pk.Species = species;
        pk.CurrentLevel = 100;
        pk.Version = version;
        var found = new List<Place>();
        foreach (var encounter in EncounterMovesetGenerator.GenerateEncounters(pk, ReadOnlyMemory<ushort>.Empty, version))
        {
            // Distribuições e eventos já encerrados não servem para achá-lo.
            if (encounter is MysteryGift or EncounterDist9 or EncounterMight9 or EncounterStatic8ND or EncounterStatic8NC) continue;
            // Só o próprio Pokémon e neste jogo; ovos e trocas de outras versões não ajudam a achá-lo.
            if (encounter.Species != species || encounter.IsEgg || !encounter.Version.Contains(version) || encounter is not ILocation { Location: > 0 } place) continue;
            var location = GameInfo.GetLocationName(false, place.Location, (byte)pk.Format, encounter.Generation, version);
            if (string.IsNullOrWhiteSpace(location) || location.StartsWith('(')) continue;
            var type = encounter.GetType().GetProperty("Type")?.GetValue(encounter)?.ToString();
            var method = encounter switch
            {
                EncounterTera9 or EncounterStatic8N or EncounterStatic8U => "Raid",
                EncounterOutbreak9 => "Outbreak",
                EncounterFixed9 => "Wild",
                EncounterSlot8 or EncounterSlot8a or EncounterSlot9a => SwitchMethod(type),
                _ when encounter.GetType().Name.StartsWith("EncounterSlot") => type ?? "Wild",
                _ when encounter.GetType().Name.StartsWith("EncounterTrade") => "Trade",
                _ => "Special",
            };
            found.Add(new Place(location, encounter.LevelMin, encounter.LevelMax, method));
        }
        return found.GroupBy(place => (place.Location, place.Method))
            .Select(group => new Place(group.Key.Location, group.Min(place => place.Min), group.Max(place => place.Max), group.Key.Method))
            // Primeiro onde ele anda solto, depois reides e casos únicos.
            .OrderBy(place => place.Method switch { "Special" or "Trade" => 2, "Raid" or "Outbreak" or "Distortion" or "SOS" => 1, _ => 0 }).ToArray();
    }
}
