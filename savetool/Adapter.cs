using PKHeX.Core;

/**
 * Leva um Pokémon para o formato de outro jogo. Onde os jogos oficiais permitem, usa a conversão deles;
 * nos demais casos (voltar de geração, por exemplo) recria o mesmo Pokémon com o que o destino conhece.
 */
static class Adapter
{
    public readonly record struct Result(PKM? Pokemon, string? Error);

    public static Result Convert(PKM pk, SaveFile save, List<Warning> warnings, out bool adapted)
    {
        adapted = false;
        if (pk.Species > save.MaxSpeciesID || !save.Personal.IsSpeciesInGame(pk.Species)) return new(null, "SPECIES");
        if (pk.IsEgg && pk.Format != save.Generation) return new(null, "EGG");
        var official = pk.GetType() == save.PKMType ? pk.Clone() : EntityConverter.ConvertToType(pk.Clone(), save.PKMType, out _);
        if (official is not null && save.Personal.IsPresentInGame(official.Species, official.Form)
            && Enumerable.Range(0, 4).All(i => official.GetMove(i) <= save.MaxMoveID))
        {
            if (official.Format > 1 && official.GetType() != pk.GetType() || official.HeldItem > save.MaxItemID) official.HeldItem = SameItem(pk, save);
            official.RefreshChecksum();
            // O HOME só devolve ao Let's Go quem veio dele.
            adapted = save is SAV7b && pk.Context != save.Context;
            var gone = Enumerable.Range(0, 4).Select(pk.GetMove).Where(move => move != 0 && !Enumerable.Range(0, 4).Select(official.GetMove).Contains(move)).ToArray();
            if (gone.Length > 0) warnings.Add(new Warning("MOVES", string.Join(", ", gone.Select(move => GameInfo.Strings.Move[move]))));
            return new(official, null);
        }
        if (pk.IsEgg) return new(null, "EGG");
        adapted = true;
        return Rebuild(pk, save, warnings) is { } rebuilt ? new(rebuilt, null) : new(null, "NO_ROUTE");
    }

    static PKM? Rebuild(PKM pk, SaveFile save, List<Warning> warnings)
    {
        var strings = GameInfo.Strings;
        var q = save.BlankPKM.Clone();
        var classic = q.Format <= 2;
        q.Species = pk.Species;
        if (pk.Form != 0)
        {
            if (q.Format >= 4 && save.Personal.IsPresentInGame(pk.Species, pk.Form)) q.Form = pk.Form;
            else if (!(q.Format == 3 && pk.Species == (int)Species.Unown && pk.Form < 28)) warnings.Add(new Warning("FORM"));
        }
        q.EXP = pk.EXP;
        if (q.CurrentLevel != pk.CurrentLevel) q.CurrentLevel = pk.CurrentLevel;

        // Dono e nome
        if (!classic)
        {
            var newest = q.Format switch { 3 => 7, 4 or 5 or 6 => 8, _ => 10 };
            q.Language = pk.Format >= 3 && pk.Language is > 0 and not 6 && pk.Language <= newest ? pk.Language
                : save.Language is > 0 and not 6 && save.Language <= newest ? save.Language : (int)LanguageID.English;
            q.SID16 = pk.SID16;
            q.OriginalTrainerGender = pk.OriginalTrainerGender;
        }
        q.TID16 = pk.TID16;
        q.OriginalTrainerName = Cut(pk.OriginalTrainerName, q.MaxStringLengthTrainer);
        if (q.OriginalTrainerName != Cut(pk.OriginalTrainerName, q.MaxStringLengthTrainer) || q.OriginalTrainerName.Length == 0) q.OriginalTrainerName = save.OT;
        q.SetDefaultNickname();
        if (pk.IsNicknamed)
        {
            var nickname = Cut(pk.Nickname, q.MaxStringLengthNickname);
            q.SetNickname(nickname);
            if (q.Nickname != nickname) q.SetDefaultNickname();
            if (q.Nickname != pk.Nickname) warnings.Add(new Warning("NICKNAME", q.Nickname));
        }

        if (classic && pk.Format > 2) warnings.Add(new Warning("CLASSIC"));
        SetStats(pk, q);
        if (classic) SetGenes(pk, q);
        else if (!SetIdentity(pk, q, warnings)) return null;
        SetMoves(pk, q, save, warnings);
        q.HeldItem = q.Format > 1 ? SameItem(pk, save) : 0;
        q.CurrentFriendship = (byte)q.PersonalInfo.BaseFriendship;
        if (q.Format >= 3)
        {
            q.Ball = pk.Format >= 3 && pk.Ball > 0 && pk.Ball <= save.MaxBallID ? pk.Ball : (byte)Ball.Poke;
            // Aparece no jogo como recebido em troca.
            q.Version = save.Version;
            q.MetLocation = q.Format switch { 3 => Locations.LinkTrade3NPC, 4 => Locations.LinkTrade4, 5 => Locations.LinkTrade5, _ => Locations.LinkTrade6 };
            q.MetLevel = (byte)q.CurrentLevel;
            if (q.Format >= 4) q.MetDate = DateOnly.FromDateTime(DateTime.Now);
        }
        q.ResetPartyStats();
        q.RefreshChecksum();
        return q.Valid ? q : null;
    }

    static string Cut(string text, int length) => text.Length > length ? text[..length] : text;

    static void SetStats(PKM pk, PKM q)
    {
        var (oldClassic, newClassic) = (pk.Format <= 2, q.Format <= 2);
        Span<int> ivs = stackalloc int[6];
        Span<int> evs = stackalloc int[6];
        pk.GetIVs(ivs);
        pk.GetEVs(evs);
        var total = 0;
        for (var i = 0; i < 6; i++)
        {
            if (oldClassic && !newClassic)
            {
                ivs[i] = ivs[i] * 2 + 1;
                // Total de 510 nas gerações novas.
                evs[i] = Math.Min((int)Math.Sqrt(evs[i]), Math.Min(252, 510 - total));
                total += evs[i];
            }
            else if (!oldClassic && newClassic)
            {
                ivs[i] /= 2;
                evs[i] = Math.Min(ushort.MaxValue, evs[i] * evs[i]);
            }
        }
        q.SetIVs(ivs);
        q.SetEVs(evs);
    }

    /** Gen 1 e 2: sexo e brilho saem dos DVs; muda o mínimo para o Pokémon continuar o mesmo. */
    static void SetGenes(PKM pk, PKM q) => SetGenes(q, pk.Gender, pk.IsShiny);

    public static void SetGenes(PKM q, byte gender, bool shiny)
    {
        var attack = q.IV_ATK;
        if (shiny) (q.IV_DEF, q.IV_SPE, q.IV_SPA) = (10, 10, 10);
        foreach (var value in Enumerable.Range(0, 16).OrderBy(value => Math.Abs(value - attack)))
        {
            q.IV_ATK = value;
            if (shiny && (value & 2) == 0) continue;
            if (q.PersonalInfo.IsDualGender && gender < 2 && q.Gender != gender) continue;
            break;
        }
        if (!shiny && q.IsShiny) q.IV_SPE = 9;
    }

    /** Gen 3 em diante: natureza, sexo, habilidade e brilho vêm do número interno (PID); procura um que mantenha todos. */
    static bool SetIdentity(PKM pk, PKM q, List<Warning> warnings)
    {
        var nature = pk.Format <= 2 ? Experience.GetNatureVC(pk.EXP) : pk.Nature;
        var info = q.PersonalInfo;
        var gender = info.IsDualGender ? pk.Gender < 2 ? pk.Gender : (byte)0 : info.FixedGender();
        // 0 e 1 são as comuns; 2 é a oculta, que só existe da 5ª geração em diante.
        var slot = pk.AbilityNumber switch { 2 => 1, 4 => 2, _ => 0 };
        if (!FindIdentity(q, nature, gender, slot, pk.IsShiny, pk.Form)) return false;
        if (pk.Format >= 3 && pk.Ability > 0 && q.Ability != pk.Ability)
            warnings.Add(new Warning("ABILITY", $"{GameInfo.Strings.Ability[pk.Ability]} → {GameInfo.Strings.Ability[q.Ability]}"));
        return true;
    }

    /** Dá a q um número interno novo com tudo isso ao mesmo tempo. form: a letra do Unown, que na 3ª geração também sai dele. */
    public static bool FindIdentity(PKM q, Nature nature, byte gender, int slot, bool shiny, byte form)
    {
        var info = q.PersonalInfo;
        if (slot >= info.AbilityCount || info.GetAbilityAtIndex(slot) == 0) slot = 0;
        var twoAbilities = info.AbilityCount > 1 && info.GetAbilityAtIndex(1) != 0 && info.GetAbilityAtIndex(1) != info.GetAbilityAtIndex(0);
        var letter = q.Species == (int)Species.Unown && q.Format == 3 ? (int)Math.Min((byte)27, form) : -1;
        var random = Random.Shared;
        for (var attempt = 0; attempt < 5_000_000; attempt++)
        {
            var pid = (uint)random.NextInt64(1L << 32);
            if (shiny) pid = (pid & 0xFFFF) | ((pid & 0xFFFF) ^ q.TID16 ^ q.SID16 ^ (uint)random.Next(8)) << 16;
            var bright = ((pid >> 16) ^ (pid & 0xFFFF) ^ q.TID16 ^ q.SID16) < (q.Format >= 6 ? 16 : 8);
            if (bright != shiny) continue;
            if (q.Format <= 4 && pid % 25 != (uint)nature) continue;
            if (q.Format <= 5 && info.IsDualGender && EntityGender.GetFromPIDAndRatio(pid, info.Gender) != gender) continue;
            if (twoAbilities && slot < 2 && q.Format <= 5 && (q.Format == 5 ? pid >> 16 & 1 : pid & 1) != slot) continue;
            if (letter >= 0 && EntityPID.GetUnownForm3(pid) != letter) continue;
            q.PID = pid;
            if (q.Format >= 6) q.EncryptionConstant = (uint)random.NextInt64(1L << 32);
            q.Nature = nature;
            if (q.Format >= 4) q.Gender = gender;
            q.RefreshAbility(slot);
            return q.Nature == nature && q.IsShiny == shiny && q.Gender == gender;
        }
        return false;
    }

    static void SetMoves(PKM pk, PKM q, SaveFile save, List<Warning> warnings)
    {
        var strings = GameInfo.Strings;
        var known = Enumerable.Range(0, 4).Select(i => (Move: pk.GetMove(i), Ups: i switch { 0 => pk.Move1_PPUps, 1 => pk.Move2_PPUps, 2 => pk.Move3_PPUps, _ => pk.Move4_PPUps }))
            .Where(entry => entry.Move != 0).ToArray();
        var kept = known.Where(entry => entry.Move <= save.MaxMoveID).ToArray();
        var lost = known.Except(kept).Select(entry => strings.Move[entry.Move]).ToArray();
        if (lost.Length > 0) warnings.Add(new Warning("MOVES", string.Join(", ", lost)));
        Span<ushort> moves = stackalloc ushort[4];
        if (kept.Length == 0)
        {
            // Nenhum golpe existe lá: ganha os que aprenderia até esse nível.
            Dex.Learnset(save.Version, q.Species, q.Form).SetEncounterMoves((byte)q.CurrentLevel, moves);
            warnings.Add(new Warning("NEW_MOVES", string.Join(", ", moves.ToArray().Where(move => move != 0).Select(move => strings.Move[move]))));
        }
        else for (var i = 0; i < kept.Length; i++) moves[i] = kept[i].Move;
        q.SetMoves(moves);
        if (kept.Length > 0) q.Move1_PPUps = kept[0].Ups;
        if (kept.Length > 1) q.Move2_PPUps = kept[1].Ups;
        if (kept.Length > 2) q.Move3_PPUps = kept[2].Ups;
        if (kept.Length > 3) q.Move4_PPUps = kept[3].Ups;
        q.HealPP();
    }

    /** O mesmo item no jogo de destino, pelo nome (a numeração muda entre as gerações); 0 se não existe lá. */
    static int SameItem(PKM pk, SaveFile save)
    {
        if (pk.Format < 2 || pk.HeldItem <= 0 || save.Generation < 2) return 0;
        if (pk.Context == save.Context) return pk.HeldItem <= save.MaxItemID ? pk.HeldItem : 0;
        var english = GameInfo.GetStrings("en");
        var from = english.GetItemStrings(pk.Context);
        var to = english.GetItemStrings(save.Context, save.Version);
        var name = pk.HeldItem < from.Length ? from[pk.HeldItem] : "";
        if (name.Length == 0 || name.StartsWith('?') || name.StartsWith("TM") || name.StartsWith("HM")) return 0;
        for (var i = 1; i < to.Length && i <= save.MaxItemID; i++)
            if (to[i].Equals(name, StringComparison.OrdinalIgnoreCase) && save.HeldItems.Contains((ushort)i)) return i;
        return 0;
    }
}
