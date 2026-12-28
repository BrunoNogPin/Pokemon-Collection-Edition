using PKHeX.Core;

/** Mochila: o que há nela, o que cabe e a mudança das quantidades (trapaça). */
static class Items
{
    /** Bolso de mentira: o dinheiro vem no mesmo pedido dos itens. */
    const string Money = "Money";

    static bool Shown(InventoryType type) => type is not InventoryType.PCItems and not InventoryType.FreeSpace;
    /** Itens-chave ficam de fora: ter um antes da hora trava a história. */
    static bool Changeable(SaveFile save, InventoryType type, int id) => Shown(type) && type is not InventoryType.KeyItems && !(save.Generation == 1 && Array.IndexOf(KantoKeyItems, id) >= 0);

    /** Na 1ª geração eles dividem o bolso com os outros: mapa, bicicleta, fósseis, chaves, varas, HMs… */
    static readonly int[] KantoKeyItems =
        [0x05, 0x06, 0x07, 0x08, 0x09, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1A, 0x1B, 0x1C, 0x1F, 0x29, 0x2A, 0x2B, 0x2C, 0x2D, 0x30, 0x32, 0x3B, 0x3F, 0x40, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4A, 0x4B, 0x4C, 0x4D, 0x4E, 0xC4, 0xC5, 0xC6, 0xC7, 0xC8];

    /** all: também os itens que o bolso aceita e ainda não estão nele, com 0. */
    public static Pouch[] Pouches(SaveFile save, GameVersion version, bool all)
    {
        var names = GameInfo.Strings.GetItemStrings(save.Context, version);
        var bag = save.Inventory;
        bool Named(int id) => id > 0 && id < names.Length && !string.IsNullOrWhiteSpace(names[id]) && names[id] != "???" && !names[id].StartsWith('(');
        BagItem Item(InventoryPouch pouch, int id, int count) => all && Changeable(save, pouch.Type, id) ? new(names[id], count, id, bag.GetMaxCount(pouch.Type, id)) : new(names[id], count);
        return bag.Pouches.Where(pouch => Shown(pouch.Type)).Select(pouch =>
        {
            var owned = pouch.Items.Where(item => item is { Index: > 0, Count: > 0 } && item.Index < names.Length).Select(item => Item(pouch, item.Index, item.Count)).ToArray();
            var missing = !all ? [] : pouch.GetAllItems().ToArray().Distinct()
                .Where(id => Named(id) && Changeable(save, pouch.Type, id) && owned.All(item => item.Id != id) && bag.IsLegal(pouch.Type, id, 1)).Select(id => Item(pouch, id, 0)).ToArray();
            return new Pouch(pouch.Type.ToString(), [.. owned, .. missing]);
        }).Where(pouch => pouch.Items.Length > 0).ToArray();
    }

    /** Com memory, escreve em patch o que muda na memória do jogo aberto; sem ela, muda o próprio save. */
    public static object Give(string file, string game, string? memory, string? rom, Wanted[] wanted, string? patch)
    {
        if (Companion.Load(file, out var data) is not { } stored) return new Failure("NO_SAVE", file);
        var current = memory is null ? null : Companion.Live(stored, data, file, game, memory, rom);
        if (memory is not null && current is null) return new Failure("NOT_LIVE");
        var save = current?.Save ?? stored;
        if (current is null && !Mover.Healthy(save)) return new Failure("SAVE_DAMAGED");
        var money = Array.Find(wanted, item => item.Type == Money);
        var bag = save.Inventory;
        var (changed, full) = (0, 0);
        foreach (var (type, id, count) in wanted.Where(item => item.Type != Money))
        {
            if (bag.Pouches.FirstOrDefault(pouch => pouch.Type.ToString() == type) is not { } pouch || !Changeable(save, pouch.Type, id) || !pouch.CanContain((ushort)id)) return new Failure("BAD_REQUEST");
            if (Set(bag, pouch, (ushort)id, Math.Clamp(count, 0, bag.GetMaxCount(pouch.Type, id)))) changed++; else full++;
        }
        bag.CopyTo(save);
        if (money is not null) { save.Money = (uint)Math.Clamp(money.Count, 0, save.MaxMoney); changed++; }
        if (current is not null)
        {
            using var output = new BinaryWriter(File.Create(patch!));
            foreach (var (region, offset, bytes) in current.Changes()) { output.Write(region); output.Write(offset); output.Write(bytes.Length); output.Write(bytes); }
            return new Given(changed, full, true);
        }
        var written = save.Write().ToArray();
        if (written.Length != new FileInfo(file).Length || SaveUtil.GetSaveFile(written.ToArray(), file) is not { } check || !Mover.Healthy(check) || check.PartyCount != save.PartyCount) return new Failure("UNEXPECTED", "save");
        File.WriteAllBytes(file + ".tmp", written);
        File.Move(file + ".tmp", file, true);
        return new Given(changed, full, false);
    }

    /** Devolve false se o bolso está cheio. */
    static bool Set(PlayerBag bag, InventoryPouch pouch, ushort id, int count)
    {
        var item = Array.Find(pouch.Items, item => item.Index == id);
        if (count == 0)
        {
            if (item is null) return true;
            // Nos jogos de Switch cada item tem o seu lugar; nos outros a lista não pode ter buracos.
            if (pouch.Items.Length > 0 && item is not IItemFavorite and not IItemNewFlag) { item.Clear(); pouch.SortByEmpty(); } else item.Count = 0;
            return true;
        }
        if (item is null || item.Count == 0)
        {
            if (pouch.GiveItem(bag, id, count) <= 0) return false;
            item = Array.Find(pouch.Items, item => item.Index == id);
        }
        if (item is null) return false;
        item.Count = count;
        return true;
    }
}
