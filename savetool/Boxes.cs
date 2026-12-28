using PKHeX.Core;

/** Cuida das caixas de um jogo ou do launcher: dá nome, põe em ordem e solta Pokémon. */
static class Boxes
{
    const int MaxAtOnce = 1000;

    /** Quantas letras cabem no nome de uma caixa; 0 onde o jogo não deixa dar nome. */
    public static int NameMax(SaveFile save) => save is not IBoxDetailName ? 0 : save.Generation <= 5 ? 8 : save.Generation <= 7 ? 14 : 16;

    public static object Rename(Slot at, string name)
    {
        if (Open(at.File, out var side) is { } problem) return problem;
        name = name.Trim();
        if (side.Bank is { } bank)
        {
            if (at.Box < 0 || name.Length > Bank.NameMax) return new Failure("BAD_REQUEST");
            bank.Rename(at.Box, name);
        }
        else
        {
            if (side.Save is not IBoxDetailName named || at.Box < 0 || at.Box >= side.Save.BoxCount || name.Length == 0 || name.Length > NameMax(side.Save)) return new Failure("BAD_REQUEST");
            named.SetBoxName(at.Box, name);
            // Os jogos antigos não têm todas as letras.
            if (named.GetBoxName(at.Box) != name) return new Failure("BOX_NAME");
        }
        return Store(side, side.Census());
    }

    /** Solta de vez. Quem segura carta ou está travado fica. */
    public static object Release(Slot[] from)
    {
        from = from.DistinctBy(slot => (slot.Box, slot.Index)).ToArray();
        if (from.Length is 0 or > MaxAtOnce || from.Any(slot => slot.File != from[0].File)) return new Failure("BAD_REQUEST");
        if (Open(from[0].File, out var side) is { } problem) return problem;
        if (from.Any(slot => slot.Box == Reader.Party) && side.Save is SAV2 johto && johto.PartyData.FirstOrDefault(Mover.HoldsMail) is { } holder) return new Failure("HOLDS_MAIL", Mover.NameOf(holder));
        var left = side.Census().ToList();
        // A equipe de trás para a frente, porque ela se fecha a cada saída.
        foreach (var slot in from.Select(side.Split).OrderByDescending(slot => slot.Index))
        {
            if (side.SharedParty && slot.Box == Reader.Party || side.InParty(slot.Box, slot.Index)) return new Failure("PARTY_SHARED");
            if (side.Get(slot.Box, slot.Index) is not { } pk || pk.Species != slot.Species) return new Failure("CHANGED");
            if (side.Locked(slot.Box, slot.Index)) return new Failure("LOCKED", Mover.NameOf(pk));
            if (side.Save is not null && Mover.HoldsMail(pk)) return new Failure("HOLDS_MAIL", Mover.NameOf(pk));
            side.Remove(slot.Box, slot.Index);
            left.Remove(pk.Species);
        }
        if (from.Any(slot => slot.Box == Reader.Party) && !side.Save!.PartyData.Any(pk => pk.Species != 0 && !pk.IsEgg)) return new Failure("LAST_IN_PARTY");
        return Store(side, left.ToArray());
    }

    /** Põe em ordem uma caixa, ou todas (box -1), juntando os Pokémon no começo. Quem o jogo prende numa casa não sai dela. */
    public static object Sort(string file, int box, string by)
    {
        if (Open(file, out var side) is { } problem) return problem;
        var (count, size) = side.Bank is { } bank ? (bank.BoxCount, Bank.BoxSize) : (side.Save!.BoxCount, side.Save.BoxSlotCount);
        // Let's Go: as caixas são uma lista só.
        if (box >= count) return new Failure("BAD_REQUEST");
        var boxes = box < 0 || side.SharedParty ? Enumerable.Range(0, count) : [box];
        var places = boxes.SelectMany(at => Enumerable.Range(0, size).Select(index => (Box: at, Index: index)))
            .Where(at => !side.Locked(at.Box, at.Index) && !side.InParty(at.Box, at.Index)).ToArray();
        var before = side.Census();
        var mons = places.Select(at => side.Get(at.Box, at.Index)).OfType<PKM>().ToArray();
        var names = StringComparer.Create(System.Globalization.CultureInfo.InvariantCulture, System.Globalization.CompareOptions.IgnoreCase | System.Globalization.CompareOptions.IgnoreNonSpace);
        var eggsLast = mons.OrderBy(pk => pk.IsEgg);
        var sorted = (by switch
        {
            "number" => eggsLast.ThenBy(pk => pk.Species).ThenBy(pk => pk.Form),
            "name" => eggsLast.ThenBy(Mover.NameOf, names).ThenBy(pk => pk.Species),
            // Quem não tem data (jogos antigos) vai para o fim.
            "met" => eggsLast.ThenBy(pk => pk.MetDate is null).ThenBy(pk => pk.MetDate).ThenBy(pk => pk.Species),
            _ => null,
        })?.ThenByDescending(pk => pk.CurrentLevel).ToArray();
        if (sorted is null) return new Failure("BAD_REQUEST");
        foreach (var (at, index) in places) if (side.Get(at, index) is not null) side.Remove(at, index);
        for (var i = 0; i < sorted.Length; i++) side.Set(sorted[i], places[i].Box, places[i].Index, false, false);
        return Store(side, before);
    }

    static Failure? Open(string file, out Mover.Side side)
    {
        side = new Mover.Side(file);
        if (side.Bank is null && side.Save is null) return new Failure("NO_SAVE");
        return side.Save is { } save && !Mover.Healthy(save) ? new Failure("SAVE_DAMAGED") : null;
    }

    /** Confere quem ficou, grava e devolve as caixas como estão agora. */
    static object Store(Mover.Side side, ushort[] expected)
    {
        side.Compact([]);
        if (!side.Census().SequenceEqual(expected.Order())) return new Failure("UNEXPECTED", "censo");
        var data = side.Export();
        if (!side.Verify(data, [])) return new Failure("UNEXPECTED", "destino");
        File.WriteAllBytes(side.File + ".tmp", data);
        File.Move(side.File + ".tmp", side.File, true);
        var view = Reader.Read(side.File, true);
        return new Moved([], null, false, [], false, view is Card card ? [card] : [], view as BankView);
    }
}
