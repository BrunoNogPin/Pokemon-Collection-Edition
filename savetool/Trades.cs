using PKHeX.Core;

/** Um Pokémon saindo das caixas do launcher para uma troca, ou chegando de uma. Data e Context: como ele fica guardado no banco. */
record Traded(string? Data, string? Context, Mon Mon, int Box, int Index, BankView? Bank = null) { public bool Ok => true; }

static class Trades
{
    /** peek: mostra; take: tira, se ainda é ele; put: guarda; look: confere um que veio de fora, sem guardar. again: pode já ter sido guardado. */
    public static object Do(string kind, Slot? to, string? data, string? context, bool again)
    {
        if (kind == "look") return Read(data, context) is { } seen ? new Traded(null, null, Reader.Describe(seen, 0, true)!, 0, 0) : new Failure("BAD_POKEMON");
        if (to is null || !Bank.Is(to.File)) return new Failure("BAD_REQUEST");
        var bank = new Bank(to.File);
        if (kind is "peek" or "take")
        {
            if (bank.Find(to.Box, to.Index) is not { } mon || Bank.Unpack(mon) is not { } pk) return new Failure("CHANGED");
            if (kind == "take")
            {
                if (mon.Data != data || mon.Context != context) return new Failure("CHANGED");
                bank.Remove(to.Box, to.Index);
            }
            // A resposta antes de gravar: se ela falhar, nada mudou.
            var answer = new Traded(mon.Data, mon.Context, Reader.Describe(pk, to.Index, true)!, to.Box, to.Index, kind == "take" ? bank.View() : null);
            if (kind == "take") Keep(bank, to.File);
            return answer;
        }
        if (kind != "put") return new Failure("BAD_REQUEST");
        if (Read(data, context) is not { } arrived) return new Failure("BAD_POKEMON");
        var (box, index) = (Math.Max(0, to.Box), Math.Clamp(to.Index, 0, Bank.BoxSize - 1));
        var isHere = again && bank.Content.Mons.Exists(mon => mon.Data == data && mon.Context == context);
        if (isHere && bank.Content.Mons.Find(mon => mon.Data == data && mon.Context == context) is { } here) (box, index) = (here.Box, here.Index);
        else
        {
            (box, index) = bank.FreeSlot(box, index);
            bank.Add(arrived, box, index);
        }
        var placed = new Traded(null, null, Reader.Describe(arrived, index, true)!, box, index, bank.View());
        if (!isHere) Keep(bank, to.File);
        return placed;
    }

    /** O que veio de outra pessoa: só passa o que a biblioteca lê, descreve e escreve de volta igual. Um que ela não descreve deixaria as caixas ilegíveis. */
    static PKM? Read(string? data, string? context)
    {
        if (data is null || !Enum.TryParse<EntityContext>(context, out var from) || !Enum.IsDefined(from) || from == EntityContext.None) return null;
        try
        {
            var bytes = Convert.FromBase64String(data);
            if (Bank.Unpack(new BankMon(0, 0, 0, from.ToString(), data), true) is not { Species: > 0 } pk || pk.Context != from) return null;
            if (pk.Species > pk.MaxSpeciesID || pk.CurrentLevel is < 1 or > 100 || !pk.Valid) return null;
            if (Enumerable.Range(0, 4).Any(slot => pk.GetMove(slot) > pk.MaxMoveID || pk.GetRelearnMove(slot) > pk.MaxMoveID)) return null; // o de um ovo só apareceria ao nascer
            if (Reader.Describe(pk, 0, true) is null) return null;
            return Bank.Pack(pk).AsSpan().SequenceEqual(bytes) ? pk : null;
        }
        catch (Exception) { return null; }
    }

    static void Keep(Bank bank, string file)
    {
        File.WriteAllBytes(file + ".tmp", bank.Export());
        File.Move(file + ".tmp", file, true);
    }
}
