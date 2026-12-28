using PKHeX.Core;

/**
 * Editor de Pokémon do Bank. Não guarda nada entre um pedido e outro: a tela leva o rascunho (Draft) e o traz de volta a cada
 * mudança, e o arquivo só é tocado em Keep. O que o jogo não aceitaria é avisado, nunca impedido.
 */
static class Editor
{
    const int MaxTries = 60; // encontros testados até achar um que o jogo aceite

    // ---------- Rascunho ----------
    static string Write(PKM pk) => $"{pk.Context}:{Convert.ToBase64String(Bank.Pack(pk))}";

    static PKM? Read(string draft) => draft.Split(':') is [var context, var data] && Enum.TryParse<EntityContext>(context, out _)
        ? Bank.Unpack(new BankMon(0, 0, 0, context, data), anySpecies: true) : null;

    /** O jogo em que o Pokémon vive. Nas caixas do launcher é um save em branco do jogo de origem, ou o da pessoa (trainer). */
    static SaveFile World(Mover.Side side, PKM? pk, string? game, string? trainer)
    {
        if (side.Save is { } save) return save;
        if (pk is null && trainer is not null && Reader.Open(trainer) is { } own) return own;
        // Até a 2ª geração o Pokémon não guarda de que jogo é.
        var version = pk is null ? Enum.Parse<GameVersion>(game!) : pk.Format > 2 && pk.Version.Context == pk.Context ? pk.Version : pk.Context.GetSingleGameVersion();
        return BlankSaveFile.Get(version);
    }

    // ---------- Pedidos ----------
    /** Abre o Pokémon da casa (ou o rascunho) e aplica as mudanças. Numa casa vazia, a primeira mudança é a espécie. */
    public static object Edit(Slot at, string? draft, Change[] changes, string? game, string? trainer)
    {
        if (Open(at, out var side, out at) is { } problem) return problem;
        var pk = draft is null ? side.Get(at.Box, at.Index) : Read(draft);
        if (draft is null && (pk?.Species ?? 0) != at.Species || pk is null && changes is not [{ Op: "species" }, ..]) return new Failure("CHANGED");
        if (pk?.IsEgg == true) return new Failure("EGG");
        var save = World(side, pk, game, trainer);
        ParseSettings.InitFromSaveFileData(save);
        foreach (var change in changes)
        {
            var next = Apply(pk, save, change);
            if (next is null) return new Failure(change.Op == "repair" ? "NO_REPAIR" : "SPECIES");
            pk = next;
        }
        // Um Pokémon novo ainda não tem história: o encontro acompanha o que a pessoa escolhe, se houver um com tudo isso.
        if (at.Species == 0 && new LegalityAnalysis(pk!) is { Valid: false } odd && !Problems(odd).Contains(nameof(CheckIdentifier.CurrentMove))) pk = Repair(save, pk!, whole: true) ?? pk;
        // Só a vida e os números calculados dependem do resto: refeitos sempre que algo muda.
        if (changes.Length > 0 && pk is not null) Settle(pk);
        return View(pk!, save, at.Index);
    }

    static Failure? Open(Slot at, out Mover.Side side, out Slot slot)
    {
        side = new Mover.Side(at.File);
        slot = side.Split(at);
        if (side.Bank is null && side.Save is null) return new Failure("NO_SAVE");
        return side.Save is { } save && !Mover.Healthy(save) ? new Failure("SAVE_DAMAGED") : null;
    }

    static Edited View(PKM pk, SaveFile save, int index)
    {
        var legality = new LegalityAnalysis(pk);
        var info = pk.PersonalInfo;
        var forms = Forms(pk, save);
        List<string> fields = ["species", "nickname", "level", "moves", "ivs", "evs", "trainer"];
        if (pk.Format > 1) fields.AddRange(["shiny", "friendship"]);
        if (pk.Format > 1 && info.IsDualGender) fields.Add("gender");
        if (pk.Format > 2) fields.AddRange(["nature", "ability", "ball", "metLevel"]);
        if (pk.Format > 1 && pk is not (PB7 or PA8)) fields.Add("item");
        if (pk is ITeraType) fields.Add("tera");
        if (pk is IAlpha and (PA8 or PA9)) fields.Add("alpha");
        if (Keepable(pk, save).Length > 1) fields.Add("form");
        var (max, total) = Training(pk);
        return new Edited(Write(pk), Reader.Describe(pk, index, true)!, fields.ToArray(), pk.Form, pk.Form < forms.Length ? forms[pk.Form] : null, pk.IsNicknamed,
            (int)Nature(pk), pk.Format > 1 ? pk.HeldItem : 0, pk.Ball, max, total, pk.MaxStringLengthNickname, legality.Valid, Problems(legality));
    }

    static string[] Problems(LegalityAnalysis legality)
    {
        if (legality.Valid) return [];
        var found = legality.Results.Where(result => !result.Valid).Select(result => result.Identifier.ToString()).ToList();
        if (!MoveResult.AllValid(legality.Info.Moves)) found.Add(nameof(CheckIdentifier.CurrentMove));
        if (!MoveResult.AllValid(legality.Info.Relearn)) found.Add(nameof(CheckIdentifier.RelearnMove));
        return found.Distinct().ToArray();
    }

    /** Uma lista de opções para um campo. Ok falso: o jogo estranharia, mas a pessoa pode escolher. */
    public static object Choices(Slot at, string? draft, string kind, string? game, string? trainer)
    {
        if (Open(at, out var side, out at) is { } problem) return problem;
        var pk = draft is null ? side.Get(at.Box, at.Index) : Read(draft);
        var save = World(side, pk, game, trainer);
        if (pk is null && kind != "species") return new Failure("BAD_REQUEST");
        var strings = GameInfo.Strings;
        return new Listed(kind switch
        {
            "species" => Enumerable.Range(1, save.MaxSpeciesID).Select(id => (ushort)id).Where(save.Personal.IsSpeciesInGame)
                .Select(id => new Choice(id, strings.Species[id], Types: Dex.Types(save.Personal.GetFormEntry(id, 0), save.Generation))).ToArray(),
            "form" => Keepable(pk!, save).Select(id => new Choice(id, Forms(pk!, save)[id])).ToArray(),
            "nature" => Enumerable.Range(0, 25).Select(id => new Choice(id, strings.Natures[id], Up: Reader.Raised(id), Down: Reader.Lowered(id))).ToArray(),
            "ability" => Abilities(pk!).Select(entry => new Choice(entry.Slot, strings.Ability[entry.Id], Note: entry.Slot == 2 ? "hidden" : null)).ToArray(),
            "item" => Items(save),
            "ball" => Balls(pk!, save),
            "move" => Moves(pk!, save),
            _ => [],
        });
    }

    /** Grava o rascunho na casa, com as mesmas conferências de uma troca. */
    public static object Keep(Slot at, string draft)
    {
        if (Open(at, out var side, out at) is { } problem) return problem;
        var old = side.Get(at.Box, at.Index);
        // A tela pode estar desatualizada (o jogo gravou depois).
        if ((old?.Species ?? 0) != at.Species) return new Failure("CHANGED");
        if (Read(draft) is not { Species: > 0, IsEgg: false } pk) return new Failure("BAD_REQUEST");
        var party = at.Box == Reader.Party;
        if (side.Locked(at.Box, at.Index)) return new Failure("LOCKED", pk.Nickname);
        if (old?.HeldItem != pk.HeldItem && (Mover.HoldsMail(pk) || old is not null && Mover.HoldsMail(old))) return new Failure("HOLDS_MAIL", pk.Nickname);
        if (old is null && party) return new Failure(side.SharedParty ? "PARTY_SHARED" : "BAD_REQUEST");
        if (side.Save is { } save && (pk.GetType() != save.PKMType || pk.Species > save.MaxSpeciesID)) return new Failure("BAD_REQUEST");

        var expected = side.Census().ToList();
        if (old is not null) expected.Remove(old.Species);
        expected.Add(pk.Species);
        pk.ResetPartyStats();
        pk.RefreshChecksum();
        side.Set(pk, at.Box, at.Index, false, false, register: true);
        var placed = new List<Placed> { new(pk.Nickname, at.Box, at.Index) };
        side.Compact(placed);
        if (!side.Census().SequenceEqual(expected.Order())) return new Failure("UNEXPECTED", "censo");
        var bytes = side.Export();
        if (!side.Verify(bytes, placed.Select(entry => (entry, pk.Species)))) return new Failure("UNEXPECTED", "destino");
        File.WriteAllBytes(side.File + ".tmp", bytes);
        File.Move(side.File + ".tmp", side.File, true);
        var view = Reader.Read(side.File, true);
        return new Moved(placed.Select(side.Join).ToArray(), null, false, [], false, view is Card card ? [card] : [], view as BankView);
    }

    // ---------- Mudanças ----------
    static PKM? Apply(PKM? pk, SaveFile save, Change change)
    {
        var (value, index) = (change.Value, change.Index);
        if (change.Op == "species")
        {
            if (value is <= 0 or > ushort.MaxValue || !save.Personal.IsSpeciesInGame((ushort)value)) return null;
            return Create(save, (ushort)value, 0, pk);
        }
        if (pk is null) return null;
        switch (change.Op)
        {
            case "repair": return Repair(save, pk);
            case "form": SetForm(pk, (byte)value); break;
            case "nickname": Name(change.Text, pk.MaxStringLengthNickname, name => pk.SetNickname(name), () => pk.Nickname); break;
            case "trainer" when !string.IsNullOrWhiteSpace(change.Text):
                Name(change.Text, pk.MaxStringLengthTrainer, name => pk.OriginalTrainerName = name, () => pk.OriginalTrainerName); break;
            case "level": pk.CurrentLevel = (byte)Math.Clamp(value, 1, 100); Grow(pk); break;
            case "metLevel": pk.MetLevel = (byte)Math.Clamp(value, 0, 100); break;
            case "friendship": pk.CurrentFriendship = (byte)Math.Clamp(value, 0, 255); break;
            case "nature": Identify(pk, nature: (Nature)Math.Clamp(value, 0, 24)); break;
            case "ability": Identify(pk, slot: Math.Clamp(value, 0, 2)); break;
            case "gender": Identify(pk, gender: (byte)Math.Clamp(value, 0, 1)); break;
            case "shiny": Identify(pk, shiny: value != 0); break;
            case "item": pk.HeldItem = Math.Clamp(value, 0, save.MaxItemID); break;
            case "ball": pk.Ball = (byte)Math.Clamp(value, 1, save.MaxBallID); break;
            case "tera" when pk is ITeraType tera: tera.SetTeraType((MoveType)Math.Clamp(value, 0, 17)); break;
            case "alpha" when pk is IAlpha and (PA8 or PA9): SetAlpha(pk, value != 0); break;
            case "iv": SetIvs(pk, at => at == index ? value : null); break;
            case "ivs": SetIvs(pk, _ => value); break;
            case "ev": SetTraining(pk, at => at == index ? value : null); break;
            case "evs": SetTraining(pk, _ => value); break;
            case "train": Train(pk, change.Text ?? ""); break;
            case "bestNature": if (pk.Format > 2) Identify(pk, nature: BestNature(pk)); break;
            case "move": SetMove(pk, index, (ushort)Math.Clamp(value, 0, save.MaxMoveID)); break;
            case "levelMoves": LevelMoves(pk, save); break;
            case "heal": pk.HealPP(); pk.Status_Condition = 0; break;
            default: return null;
        }
        return pk;
    }

    /** Escreve um nome. O jogo corta na primeira letra que não tem (o "ã" de João, nos antigos): nesse caso, vai sem os acentos. */
    static void Name(string? text, int max, Action<string> write, Func<string> written)
    {
        var name = (text ?? "").Trim();
        if (name.Length > max) name = name[..max];
        write(name);
        if (name == "" || written().Equals(name, StringComparison.OrdinalIgnoreCase)) return;
        write(string.Concat(name.Select(letter => Accents.IndexOf(letter) is >= 0 and var at ? Plain[at] : letter)));
    }
    const string Accents = "áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ", Plain = "aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN";

    /** Vida, Ataque, Defesa, Atq. Esp., Def. Esp. e Velocidade: a ordem da ficha. Na 1ª geração, os dois especiais são um só. */
    static void SetIvs(PKM pk, Func<int, int?> wanted)
    {
        int? At(int index) => wanted(index) is { } value ? Math.Clamp(value, 0, pk.MaxIV) : null;
        var (gender, shiny) = (pk.Gender, pk.IsShiny);
        if (At(1) is { } attack) pk.IV_ATK = attack;
        if (At(2) is { } defense) pk.IV_DEF = defense;
        if (At(3) is { } special) pk.IV_SPA = special;
        if (pk.Format > 2) { if (At(4) is { } guard) pk.IV_SPD = guard; if (At(0) is { } health) pk.IV_HP = health; }
        if (At(pk.Format == 1 ? 4 : 5) is { } speed) pk.IV_SPE = speed;
    }

    static (int Max, int Total) Training(PKM pk) => pk switch
    {
        PB7 => (200, 1200), PA8 => (10, 60), { Format: <= 2 } => (ushort.MaxValue, ushort.MaxValue * 6), { Format: <= 5 } => (255, 510), _ => (252, 510),
    };

    static void SetTraining(PKM pk, Func<int, int?> wanted)
    {
        var (max, total) = Training(pk);
        int[] now = pk switch
        {
            PB7 b => [b.AV_HP, b.AV_ATK, b.AV_DEF, b.AV_SPA, b.AV_SPD, b.AV_SPE],
            PA8 a => [a.GV_HP, a.GV_ATK, a.GV_DEF, a.GV_SPA, a.GV_SPD, a.GV_SPE],
            _ => [pk.EV_HP, pk.EV_ATK, pk.EV_DEF, pk.EV_SPA, pk.EV_SPD, pk.EV_SPE],
        };
        for (var i = 0; i < 6; i++)
        {
            // Na 1ª geração a ficha tem cinco: a Velocidade é a quinta.
            var shown = pk.Format == 1 ? i switch { 4 => 3, 5 => 4, _ => i } : i;
            if (wanted(shown) is { } value) now[i] = Math.Clamp(value, 0, Math.Min(max, total - (now.Sum() - now[i])));
        }
        switch (pk)
        {
            case PB7 b: (b.AV_HP, b.AV_ATK, b.AV_DEF, b.AV_SPA, b.AV_SPD, b.AV_SPE) = ((byte)now[0], (byte)now[1], (byte)now[2], (byte)now[3], (byte)now[4], (byte)now[5]); break;
            case PA8 a: (a.GV_HP, a.GV_ATK, a.GV_DEF, a.GV_SPA, a.GV_SPD, a.GV_SPE) = ((byte)now[0], (byte)now[1], (byte)now[2], (byte)now[3], (byte)now[4], (byte)now[5]); break;
            default: (pk.EV_HP, pk.EV_ATK, pk.EV_DEF, pk.EV_SPA, pk.EV_SPD, pk.EV_SPE) = (now[0], now[1], now[2], now[3], now[4], now[5]); break;
        }
    }

    /** Treinos prontos. Onde não há limite somado (Game Boy, Let's Go e Arceus), é tudo no máximo. */
    static void Train(PKM pk, string kind)
    {
        SetTraining(pk, _ => 0);
        var (max, total) = Training(pk);
        int[] spread = total != 510 ? [max, max, max, max, max, max] : kind switch
        {
            "physical" => [4, 252, 0, 0, 0, 252],
            "special" => [4, 0, 0, 252, 0, 252],
            "defense" => [252, 0, 252, 0, 4, 0],
            "guard" => [252, 0, 4, 0, 252, 0],
            _ => [85, 85, 85, 85, 85, 85],
        };
        SetTraining(pk, at => at < spread.Length ? spread[at] : null);
    }

    static Nature BestNature(PKM pk)
    {
        var info = pk.PersonalInfo;
        if (Math.Max(info.ATK, info.SPA) < 75 && Math.Max(info.DEF, info.SPD) > Math.Max(info.ATK, info.SPA)) return info.DEF >= info.SPD ? PKHeX.Core.Nature.Bold : PKHeX.Core.Nature.Calm;
        var fast = info.SPE >= 80;
        return info.ATK >= info.SPA ? fast ? PKHeX.Core.Nature.Jolly : PKHeX.Core.Nature.Adamant : fast ? PKHeX.Core.Nature.Timid : PKHeX.Core.Nature.Modest;
    }

    public static Nature Nature(PKM pk) => pk.Format >= 8 ? pk.StatAlignment : pk.Nature;

    static int AbilitySlot(PKM pk) => pk.Format < 3 ? 0 : pk.AbilityNumber switch { 2 => 1, 4 => 2, _ => 0 };

    /**
     * Natureza, sexo, habilidade e brilho. Até a 5ª geração eles saem do mesmo número interno: mudar um pede um número novo que
     * mantenha os outros. Nas duas primeiras saem dos DVs.
     */
    static void Identify(PKM pk, Nature? nature = null, byte? gender = null, int? slot = null, bool? shiny = null)
    {
        if (pk.Format <= 2)
        {
            if (gender is { } sex) Adapter.SetGenes(pk, sex, pk.IsShiny);
            if (shiny is { } glow && glow != pk.IsShiny) Adapter.SetGenes(pk, pk.Gender, glow);
            return;
        }
        if (pk.Format <= 5)
        {
            var info = pk.PersonalInfo;
            Adapter.FindIdentity(pk, nature ?? pk.Nature, gender ?? (info.IsDualGender ? pk.Gender : info.FixedGender()), slot ?? AbilitySlot(pk), shiny ?? pk.IsShiny, pk.Form);
            return;
        }
        if (nature is { } wanted)
        {
            // Nos jogos de Switch há a de nascença e a que vale nos atributos: as duas mudam, a não ser que só a segunda possa.
            var before = pk.Nature;
            pk.Nature = wanted;
            if (pk.Format >= 8) pk.StatAlignment = wanted;
            if (pk.Format >= 8 && !new LegalityAnalysis(pk).Valid)
            {
                pk.Nature = before;
                if (!new LegalityAnalysis(pk).Valid) pk.Nature = wanted;
            }
        }
        if (gender is { } to) { pk.Gender = to; if (FormFollowsGender(pk)) pk.Form = to; }
        if (slot is { } ability) pk.RefreshAbility(ability);
        if (shiny is { } bright && bright != pk.IsShiny) pk.SetIsShiny(bright);
    }

    static bool IsAlpha(PKM pk) => pk is IAlpha { IsAlpha: true };

    /** Alfa dos Legends: a marca e o tamanho, que nele é sempre o maior. Ao deixar de ser, volta a um tamanho comum. */
    static void SetAlpha(PKM pk, bool on)
    {
        if (pk is not IAlpha marked || marked.IsAlpha == on) return;
        marked.IsAlpha = on;
        if (pk is IScaledSize3 size) size.Scale = on ? byte.MaxValue : (byte)128;
        if (pk is not PA8 arceus) return;
        (arceus.HeightScalar, arceus.WeightScalar) = on ? (byte.MaxValue, byte.MaxValue) : ((byte)128, (byte)128);
        arceus.ResetHeight();
        arceus.ResetWeight();
    }

    static bool FormFollowsGender(PKM pk) => (Species)pk.Species is Species.Meowstic or Species.Indeedee or Species.Oinkologne or Species.Basculegion;

    static void SetForm(PKM pk, byte form)
    {
        var slot = AbilitySlot(pk);
        pk.Form = form;
        if (FormFollowsGender(pk)) pk.Gender = (byte)(form & 1);
        if (pk.Format == 3) Adapter.FindIdentity(pk, pk.Nature, pk.Gender, slot, pk.IsShiny, form); // a letra do Unown sai do número interno
        else if (pk.Format > 2) pk.RefreshAbility(slot);
    }

    /** Um golpe repetido troca de lugar com o que estava na casa. */
    static void SetMove(PKM pk, int index, ushort move)
    {
        if (index is < 0 or > 3) return;
        var moves = Enumerable.Range(0, 4).Select(pk.GetMove).ToArray();
        if (move != 0 && Array.IndexOf(moves, move) is >= 0 and var other) moves[other] = moves[index];
        moves[index] = move;
        PutMoves(pk, moves.Where(id => id != 0).Concat(new ushort[4]).Take(4).ToArray());
    }

    static void PutMoves(PKM pk, ushort[] moves)
    {
        pk.SetMoves(moves);
        (pk.Move1_PPUps, pk.Move2_PPUps, pk.Move3_PPUps, pk.Move4_PPUps) = (0, 0, 0, 0);
        pk.HealPP();
        // Com um encontro impossível, a biblioteca pode não saber de que evoluções ele veio.
        try
        {
            var legality = new LegalityAnalysis(pk);
            if (pk is ITechRecord record) record.SetRecordFlags(moves, legality.Info.EvoChainsAllGens.Get(pk.Context));
            if (legality.Parsed && !MoveResult.AllValid(legality.Info.Relearn)) pk.SetRelearnMoves(legality);
        }
        catch (ArgumentOutOfRangeException) { }
    }

    static void LevelMoves(PKM pk, SaveFile save)
    {
        Span<ushort> moves = stackalloc ushort[4];
        try { new LegalityAnalysis(pk).GetSuggestedCurrentMoves(moves, MoveSourceType.Encounter); } catch (ArgumentOutOfRangeException) { }
        if (moves[0] == 0) Dex.Learnset(save.Version, pk.Species, pk.Form).SetEncounterMoves(pk.CurrentLevel, moves);
        if (moves[0] != 0) PutMoves(pk, moves.ToArray());
    }

    // ---------- Pokémon do nada ----------
    /** Um Pokémon da espécie, com um encontro que o jogo reconhece. like: o que ele substitui, de quem herda o que for possível. */
    static PKM? Create(SaveFile save, ushort species, byte form, PKM? like)
    {
        var level = like?.CurrentLevel ?? 0;
        PKM? spare = null;
        // Em Hisui e em Paldea há quem só exista na forma regional: sem um encontro da pedida, vale a de outra.
        var forms = Enumerable.Range(0, save.Personal.GetFormEntry(species, 0).FormCount).Select(id => (byte)id).Where(id => save.Personal.IsPresentInGame(species, id));
        foreach (var pk in new[] { form }.Concat(forms.Where(id => id != form)).Take(4).SelectMany(id => Encounters(save, Owner(save, like), species, id, EncounterCriteria.Unrestricted)))
        {
            if (level > pk.CurrentLevel) pk.CurrentLevel = level;
            LevelMoves(pk, save);
            if (like is not null) Inherit(pk, like);
            Grow(pk);
            Settle(pk);
            if (new LegalityAnalysis(pk).Valid) return pk;
            spare ??= pk;
        }
        return spare ?? Bare(save, species, form, like);
    }

    /** Refaz o encontro de um Pokémon que o jogo estranharia, mantendo o que a pessoa escolheu. whole: só vale se couber tudo. null se não houver um. */
    static PKM? Repair(SaveFile save, PKM old, bool whole = false)
    {
        if (new LegalityAnalysis(old).Valid) return old;
        var criteria = old.Format < 3 ? EncounterCriteria.Unrestricted : EncounterCriteria.Unrestricted with { Nature = old.Nature, Gender = (Gender)old.Gender, Shiny = old.IsShiny ? Shiny.Always : Shiny.Never };
        var found = Encounters(save, Owner(save, old), old.Species, old.Form, criteria, IsAlpha(old)).ToArray();
        // Primeiro com tudo; depois abrindo mão dos golpes e dos atributos de nascença; por fim, da marca de Alfa.
        foreach (var (moves, ivs, alpha) in whole ? [(true, true, true)] : new[] { (true, true, true), (false, true, true), (true, false, true), (false, false, true), (true, true, false), (false, false, false) })
        {
            foreach (var pk in found)
            {
                var made = pk.Clone();
                made.CurrentLevel = Math.Max(old.CurrentLevel, made.CurrentLevel);
                Inherit(made, old, ivs);
                if (ivs && !Ivs(made).SequenceEqual(Ivs(old))) continue;
                if (moves) PutMoves(made, Enumerable.Range(0, 4).Select(old.GetMove).ToArray()); else LevelMoves(made, save);
                if (made.IsShiny != old.IsShiny) made.SetIsShiny(old.IsShiny);
                if (alpha) SetAlpha(made, IsAlpha(old));
                Grow(made);
                Settle(made);
                if (!new LegalityAnalysis(made).Valid) continue;
                if (!moves) KeepMoves(made, old);
                return made;
            }
        }
        return null;
    }

    /** Devolve, um a um, os golpes de antes que cabem no encontro novo, no lugar dos que não eram dele. */
    static void KeepMoves(PKM made, PKM old)
    {
        var before = Enumerable.Range(0, 4).Select(old.GetMove).Where(move => move != 0).ToArray();
        foreach (var move in before)
        {
            var now = Enumerable.Range(0, 4).Select(made.GetMove).ToArray();
            var place = Array.FindIndex(now, id => id == 0 || !before.Contains(id));
            if (place < 0 || now.Contains(move)) continue;
            Try(made, copy => { SetMove(copy, place, move); copy.RefreshChecksum(); });
        }
    }

    /** Let's Go: cada nível dá um pouco de treino, e menos que isso o jogo estranharia. */
    static void Grow(PKM pk)
    {
        if (pk is not PB7 partner) return;
        var least = new byte[6];
        AwakeningUtil.SetExpectedMinimumAVs(partner, least);
        int[] now = Reader.Trained(pk);
        SetTraining(pk, at => Math.Max(now[at], least[at]));
    }

    /** Refaz o que o jogo calcula a partir do resto. */
    static void Settle(PKM pk)
    {
        if (pk is IScaledSizeValue body) { body.ResetHeight(); body.ResetWeight(); }
        pk.ResetPartyStats();
        if (pk is PB7 partner) partner.ResetCP();
        pk.RefreshChecksum();
    }

    /** Apelido, treino, amizade, item e, quando não estraga o encontro, os atributos, a natureza e o brilho. */
    static void Inherit(PKM pk, PKM old, bool ivs = true)
    {
        if (old.IsNicknamed) pk.SetNickname(old.Nickname);
        if (old.Format > 1) { pk.CurrentFriendship = old.CurrentFriendship; pk.HeldItem = old.HeldItem; }
        var trained = Reader.Trained(old);
        SetTraining(pk, _ => 0);
        SetTraining(pk, at => at < trained.Length ? trained[at] : null);
        Try(pk, copy => { if (old.IsShiny) Identify(copy, shiny: true); });
        Try(pk, copy => { if (old.Format > 2) Identify(copy, nature: Nature(old)); });
        if (ivs) Try(pk, copy => { var kept = Ivs(old); if (copy.Format > 2) SetIvs(copy, at => kept[at]); });
        if (old.Format < 3 || old.Species != pk.Species) return;
        Try(pk, copy => Identify(copy, slot: AbilitySlot(old)));
        Try(pk, copy => copy.Ball = old.Ball);
    }

    static int[] Ivs(PKM pk) => [pk.IV_HP, pk.IV_ATK, pk.IV_DEF, pk.IV_SPA, pk.IV_SPD, pk.IV_SPE];

    /** De quem é o Pokémon refeito: do dono que ele já tinha. */
    static ITrainerInfo Owner(SaveFile save, PKM? old) => old is null || old.OriginalTrainerName == save.OT && old.ID32 == save.ID32 ? save
        : new SimpleTrainerInfo(save) { OT = old.OriginalTrainerName, ID32 = old.ID32, Gender = old.OriginalTrainerGender, Language = old.Format < 3 ? save.Language : old.Language };

    /** Aplica se o jogo continuar aceitando, ou se já não aceitava. */
    static void Try(PKM pk, Action<PKM> change)
    {
        var copy = pk.Clone();
        change(copy);
        if (new LegalityAnalysis(copy).Valid || !new LegalityAnalysis(pk).Valid) change(pk);
    }

    /** Primeiro os encontros do próprio jogo, dos comuns aos de evento; depois os de outros jogos que chegam até ele. */
    static IEnumerable<PKM> Encounters(SaveFile save, ITrainerInfo owner, ushort species, byte form, EncounterCriteria criteria, bool alpha = false)
    {
        var versions = GameUtil.GetVersionsWithinRange(save.BlankPKM, save.Context).Where(version => version.Context != EntityContext.None).ToArray();
        var own = versions.Where(version => version == save.Version || save.Version.Contains(version)).ToArray();
        var clock = System.Diagnostics.Stopwatch.StartNew();
        foreach (var group in new[] { own, versions.Except(own).OrderByDescending(version => version.Context == save.Context).ToArray() })
        {
            if (group.Length == 0) continue;
            var probe = save.BlankPKM.Clone();
            (probe.Species, probe.Form, probe.CurrentLevel) = (species, form, 100);
            probe.Gender = probe.GetSaneGender();
            var found = EncounterMovesetGenerator.GenerateEncounters(probe, save, ReadOnlyMemory<ushort>.Empty, group).Take(400)
                .OrderBy(encounter => alpha && encounter is not IAlphaReadOnly { IsAlpha: true }).ThenBy(Rank).ThenBy(encounter => encounter.Species == species ? 0 : 1).ThenBy(encounter => encounter.LevelMin).Take(MaxTries).ToArray();
            foreach (var encounter in found)
            {
                if (clock.ElapsedMilliseconds > 4000) yield break;
                if (Make(encounter, save, owner, species, form, criteria) is { } pk) yield return pk;
            }
        }
    }

    static int Rank(IEncounterable encounter) => encounter switch
    {
        MysteryGift => 4,
        IFixedTrainer => 3,
        { IsEgg: true } => 2,
        // Reides: o sorteio amarra atributos, natureza e brilho, e mudar um deles estragaria os outros.
        EncounterStatic8N or EncounterStatic8NC or EncounterStatic8ND or EncounterStatic8U or EncounterTera9 or EncounterDist9 or EncounterMight9 => 2,
        _ => 0,
    };

    static PKM? Make(IEncounterable encounter, SaveFile save, ITrainerInfo owner, ushort species, byte form, EncounterCriteria criteria)
    {
        try
        {
            if (encounter is not IEncounterConvertible source) return null;
            var pk = source.ConvertToPKM(owner, criteria);
            if (pk.IsEgg) pk.ForceHatchPKM(owner);
            if (Mover.HoldsMail(pk)) pk.HeldItem = 0;
            if (pk.GetType() != save.PKMType && EntityConverter.ConvertToType(pk, save.PKMType, out _) is { } moved) pk = moved;
            if (pk.GetType() != save.PKMType) return null;
            // De outro dono: está com quem joga, como depois de uma troca. Nas caixas do launcher, com ninguém.
            if (owner != save && save.State.Exportable) Pass(pk, save);
            if (pk.Species == species && pk.Form == form) return pk;
            // Encontrado antes de evoluir: evolui, no menor nível em que isso é possível.
            var (slot, named) = (AbilitySlot(pk), pk.IsNicknamed);
            pk.Species = species;
            pk.Form = form;
            if (!named) pk.ClearNickname(); // o nome da espécie nova, e não o de antes de evoluir
            if (pk.Format > 2) pk.RefreshAbility(slot);
            if (pk.Format > 5) pk.Gender = pk.GetSaneGender();
            int low = pk.CurrentLevel, high = 100;
            bool Fits(int level) { pk.CurrentLevel = (byte)level; LevelMoves(pk, save); return new LegalityAnalysis(pk).Valid; }
            if (Fits(low)) return pk;
            if (!Fits(high))
            {
                // Há quem só evolua trocado: passa por outro treinador e volta.
                if (!Pass(pk, new SimpleTrainerInfo(save.Version) { OT = "Ash", TID16 = 1, SID16 = 1, Language = save.Language })) return null;
                Pass(pk, owner == save || !save.State.Exportable ? owner : save);
                if (Fits(low)) return pk;
                if (!Fits(high)) return null;
            }
            while (low + 1 < high) { var middle = (low + high) / 2; if (Fits(middle)) high = middle; else low = middle; }
            pk.CurrentLevel = (byte)high;
            return pk;
        }
        catch (Exception error) { Console.Error.WriteLine($"encontro: {error.Message}"); return null; }
    }

    /** Entrega o Pokémon a um treinador, como numa troca. O do Brilliant Diamond sabe fazer, mas a biblioteca não o declara. */
    static bool Pass(PKM pk, ITrainerInfo trainer)
    {
        switch (pk)
        {
            case IHandlerUpdate traded: traded.UpdateHandler(trainer); return true;
            case PB8 sinnoh: sinnoh.UpdateHandler(trainer); return true;
            default: return false;
        }
    }

    /** Ninguém o encontra nesse jogo: é feito mesmo assim, e a tela avisa. */
    static PKM Bare(SaveFile save, ushort species, byte form, PKM? like)
    {
        var pk = save.BlankPKM.Clone();
        (pk.Species, pk.Form, pk.OriginalTrainerName, pk.ID32) = (species, form, save.OT, save.ID32);
        pk.CurrentLevel = like?.CurrentLevel ?? 5;
        if (pk.Format > 2) { pk.Language = save.Language; pk.OriginalTrainerGender = save.Gender; pk.Version = save.Version; pk.Ball = (byte)Ball.Poke; pk.MetLevel = pk.CurrentLevel; }
        if (pk.Format > 3) pk.MetDate = DateOnly.FromDateTime(DateTime.Now);
        pk.ClearNickname();
        if (pk.Format is > 2 and <= 5) Adapter.FindIdentity(pk, (Nature)Random.Shared.Next(25), pk.GetSaneGender(), 0, false, form);
        else if (pk.Format > 5) { pk.PID = Util.Rand32(); pk.SetRandomEC(); pk.Gender = pk.GetSaneGender(); pk.RefreshAbility(0); }
        LevelMoves(pk, save);
        if (like is not null) Inherit(pk, like);
        return pk;
    }

    // ---------- Listas ----------
    static string[] Forms(PKM pk, SaveFile save) => FormConverter.GetFormList(pk.Species, GameInfo.Strings.types, GameInfo.Strings.forms, GameInfo.GenderSymbolUnicode, save.Context);

    /** Formas em que ele pode ficar guardado: as de batalha voltam ao normal sozinhas, e a 3ª geração só guarda a letra do Unown. */
    static int[] Keepable(PKM pk, SaveFile save) => pk.Format < 3 || pk.Format == 3 && pk.Species != (int)Species.Unown ? []
        : Enumerable.Range(0, Forms(pk, save).Length).Where(id => save.Personal.IsPresentInGame(pk.Species, (byte)id) && !FormInfo.IsBattleOnlyForm(pk.Species, (byte)id, pk.Format)).ToArray();

    static IEnumerable<(int Slot, int Id)> Abilities(PKM pk)
    {
        var info = pk.PersonalInfo;
        return Enumerable.Range(0, info.AbilityCount).Select(slot => (slot, info.GetAbilityAtIndex(slot))).Where(entry => entry.Item2 != 0).DistinctBy(entry => entry.Item2);
    }

    static Choice[] Items(SaveFile save)
    {
        var names = GameInfo.Strings.GetItemStrings(save.Context, save.Version);
        var held = save.HeldItems.ToArray().Distinct().Where(id => id > 0 && id < names.Length && !string.IsNullOrWhiteSpace(names[id]) && !names[id].StartsWith('?') && names[id] != "???" && !Mail(save, id));
        return [new Choice(0, ""), .. held.Select(id => new Choice(id, names[id])).OrderBy(item => item.Name, StringComparer.CurrentCultureIgnoreCase)];
    }

    /** O texto de uma carta fica à parte no save: um Pokémon não pode ganhar uma por aqui. */
    static bool Mail(SaveFile save, int id) { var pk = save.BlankPKM.Clone(); (pk.Species, pk.HeldItem) = (1, id); return Mover.HoldsMail(pk); }

    static Choice[] Balls(PKM pk, SaveFile save)
    {
        Span<Ball> legal = stackalloc Ball[64];
        var allowed = legal[..BallApplicator.GetLegalBalls(legal, pk)].ToArray();
        var names = GameInfo.Strings.balllist;
        return Enumerable.Range(1, save.MaxBallID).Where(id => id < names.Length && !string.IsNullOrWhiteSpace(names[id]))
            .Select(id => new Choice(id, names[id], Ok: allowed.Contains((Ball)id))).OrderByDescending(ball => ball.Ok).ToArray();
    }

    static Choice[] Moves(PKM pk, SaveFile save)
    {
        var learnable = new LegalMoveInfo();
        learnable.ReloadMoves(new LegalityAnalysis(pk)); // sem saber, todos ficam como estranhos
        return new FilteredGameDataSource(save, GameInfo.Sources).Moves.Where(move => move.Value > 0)
            .Select(move => new Choice(move.Value, move.Text, Types: [MoveInfo.GetType((ushort)move.Value, pk.Context)], Ok: learnable.CanLearn((ushort)move.Value)))
            .OrderByDescending(move => move.Ok).ToArray();
    }
}

/** Op: o campo. Index: qual atributo ou golpe. */
record Change(string Op, int Value = 0, int Index = 0, string? Text = null);
/** Up e Down: atributos de uma natureza. Note "hidden": habilidade oculta. */
record Choice(int Id, string Name, int[]? Types = null, string? Note = null, bool Ok = true, int? Up = null, int? Down = null);
record Listed(Choice[] Choices) { public bool Ok => true; }
/** Fields: o que dá para mudar neste jogo. EvMax e EvTotal: limite de cada atributo e da soma. Problems: partes que o jogo estranharia. */
record Edited(string Draft, Mon Mon, string[] Fields, int Form, string? FormName, bool Nicknamed, int Nature, int Item, int Ball, int EvMax, int EvTotal, int NameMax,
    bool Legal, string[] Problems) { public bool Ok => true; }
