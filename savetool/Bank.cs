using System.Text.Json;
using PKHeX.Core;

/** Caixas do launcher: cada Pokémon fica no formato original, sem perder nada. */
record BankMon(int Box, int Index, ushort Species, string Context, string Data);
record BankFile(int Version, List<BankMon> Mons, List<ushort> Dex);

sealed class Bank
{
    public const int BoxCount = 32;
    public const int BoxSize = 30;
    public readonly BankFile Content;

    public static bool Is(string file) => file.EndsWith(".json", StringComparison.OrdinalIgnoreCase);

    public Bank(string file)
    {
        Content = File.Exists(file) ? Parse(File.ReadAllBytes(file)) : new BankFile(1, [], []);
    }

    static BankFile Parse(byte[] data)
    {
        var content = JsonSerializer.Deserialize(data, Json.Default.BankFile);
        if (content is not { Version: 1, Mons: not null, Dex: not null }) throw new InvalidDataException("banco desconhecido");
        return content;
    }

    public BankMon? Find(int box, int index) => Content.Mons.Find(mon => mon.Box == box && mon.Index == index);

    public void Remove(int box, int index) => Content.Mons.RemoveAll(mon => mon.Box == box && mon.Index == index);

    public void Add(PKM pk, int box, int index)
    {
        Content.Mons.Add(new BankMon(box, index, pk.Species, pk.Context.ToString(), Convert.ToBase64String(Pack(pk))));
        if (!pk.IsEgg) Register([pk.Species]);
    }

    /** Anota na Pokédex do launcher; true se havia alguém novo. */
    public bool Register(IEnumerable<ushort> species)
    {
        var added = species.Except(Content.Dex).ToArray();
        Content.Dex.AddRange(added);
        Content.Dex.Sort();
        return added.Length > 0;
    }

    public (int, int)? FreeSlot(int first)
    {
        for (var step = 0; step < BoxCount; step++)
            for (var index = 0; index < BoxSize; index++)
                if (Find((first + step) % BoxCount, index) is null) return ((first + step) % BoxCount, index);
        return null;
    }

    public static byte[] Pack(PKM pk)
    {
        switch (pk)
        {
            case PK1 gb: return PokeList1.WrapSingle(gb);
            case PK2 gbc: return PokeList2.WrapSingle(gbc);
        }
        var data = new byte[pk.SIZE_STORED];
        pk.WriteDecryptedDataStored(data);
        return data;
    }

    public static PKM? Unpack(BankMon mon)
    {
        var data = Convert.FromBase64String(mon.Data);
        var context = Enum.Parse<EntityContext>(mon.Context);
        var pk = context switch
        {
            EntityContext.Gen1 => PokeList1.ReadFromSingle(data),
            EntityContext.Gen2 => PokeList2.ReadFromSingle(data),
            _ => EntityFormat.GetFromBytes(data, context),
        };
        return pk?.Species == mon.Species ? pk : null;
    }

    public byte[] Export()
    {
        var data = JsonSerializer.SerializeToUtf8Bytes(Content, Json.Default.BankFile);
        // Confere relendo antes de gravar.
        if (Parse(data).Mons.Any(mon => Unpack(mon) is null)) throw new InvalidDataException("banco ilegível");
        return data;
    }

    public BankView View()
    {
        var boxes = Enumerable.Range(0, BoxCount).Select(box => new BoxInfo($"{box + 1}", BoxSize, Content.Mons.Where(mon => mon.Box == box)
            .Select(mon => Unpack(mon) is { } pk ? Reader.Describe(pk, mon.Index, true) : null).OfType<Mon>().ToArray())).ToArray();
        return new BankView(boxes, Content.Mons.Count);
    }
}
