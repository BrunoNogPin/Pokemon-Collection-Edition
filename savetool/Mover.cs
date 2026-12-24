using PKHeX.Core;

static class Mover
{
    /** Uma ponta da troca: um save ou as caixas do launcher. */
    sealed class Side(Slot slot)
    {
        public readonly Slot Slot = slot;
        public readonly Bank? Bank = Bank.Is(slot.File) ? new Bank(slot.File) : null;
        public readonly SaveFile? Save = Bank.Is(slot.File) ? null : Reader.Open(slot.File);

        public PKM? Pokemon => Bank is not null ? Bank.Find(Slot.Box, Slot.Index) is { } mon ? Bank.Unpack(mon) : null
            : Slot.Box == Reader.Party ? Save!.GetPartySlotAtIndex(Slot.Index) : Save!.GetBoxSlotAtIndex(Slot.Box, Slot.Index);

        public void Remove()
        {
            if (Bank is not null) Bank.Remove(Slot.Box, Slot.Index);
            else if (Slot.Box == Reader.Party) Save!.DeletePartySlot(Slot.Index);
            else Save!.SetBoxSlotAtIndex(Save.BlankPKM, Slot.Box, Slot.Index, EntityImportSettings.None);
        }

        public (int, int)? Place(PKM pk)
        {
            if (Bank is not null)
            {
                var free = Slot.Index >= 0 && Bank.Find(Slot.Box, Slot.Index) is null ? (Slot.Box, Slot.Index) : Bank.FreeSlot(Slot.Box);
                if (free is var (box, index)) Bank.Add(pk, box, index);
                return free;
            }
            var place = FreeSlot(Save!, Slot);
            if (place is var (b, i)) Save!.SetBoxSlotAtIndex(pk, b, i);
            return place;
        }

        public byte[] Export()
        {
            if (Bank is not null) return Bank.Export();
            var data = Save!.Write().ToArray();
            if (Save is SAV3 && data.Length >= 0x20000) File.ReadAllBytes(Slot.File).AsSpan(Gen3Extra, 0x2000).CopyTo(data.AsSpan(Gen3Extra));
            return data;
        }

        /** Relê o resultado: tamanho, somas e, no destino, o Pokémon no lugar. */
        public bool Verify(byte[] data, (int Box, int Index, ushort Species)? placed)
        {
            if (Bank is not null) return true; // Export já releu tudo
            return data.Length == new FileInfo(Slot.File).Length && SaveUtil.GetSaveFile(data.ToArray(), Slot.File) is { } check && Healthy(check)
                && (placed is not var (box, index, species) || check.GetBoxSlotAtIndex(box, index).Species == species);
        }
    }

    public static object Move(Slot from, Slot to, bool dryRun)
    {
        if (Path.GetFullPath(from.File).Equals(Path.GetFullPath(to.File), StringComparison.OrdinalIgnoreCase)) return new Failure("SAME_SAVE");
        var (source, target) = (new Side(from), new Side(to));
        if ((source.Bank is null && source.Save is null) || (target.Bank is null && target.Save is null)) return new Failure("NO_SAVE");
        // Save com soma errada: melhor não mexer.
        if ((source.Save is { } s && !Healthy(s)) || (target.Save is { } t && !Healthy(t))) return new Failure("SAVE_DAMAGED");

        var pk = source.Pokemon;
        // A tela pode estar desatualizada (o jogo gravou depois): confere antes de mover.
        if (pk is null || pk.Species == 0 || pk.Species != from.Species) return new Failure("CHANGED");
        if (source.Save is { } save)
        {
            if (from.Box == Reader.Party && (save.PartyCount <= 1 || save.IsPartyAllEggs(from.Index))) return new Failure("LAST_IN_PARTY");
            if (from.Box != Reader.Party && save.IsBoxSlotLocked(from.Box, from.Index)) return new Failure("LOCKED");
        }
        if (HoldsMail(pk)) return new Failure("HOLDS_MAIL");

        var warnings = new List<Warning>();
        var adapted = false;
        PKM ready = pk.Clone();
        if (target.Save is { } destination)
        {
            var result = Adapter.Convert(pk, destination, warnings, out adapted);
            if (result.Error is not null) return new Failure(result.Error);
            ready = result.Pokemon!;
            if (pk.Format > 1 && pk.HeldItem > 0 && ready.HeldItem == 0)
            {
                var item = GameInfo.Strings.GetItemStrings(pk.Context)[pk.HeldItem];
                // Cristal Z equipado é só uma cópia: o original nunca sai da mochila.
                if (pk.Format == 7 && GameInfo.GetStrings("en").GetItemStrings(pk.Context)[pk.HeldItem].EndsWith("ium Z")) { }
                else if (source.Save is null) warnings.Add(new Warning("ITEM_LOST", item));
                else if (ReturnToBag(source.Save, (ushort)pk.HeldItem)) warnings.Add(new Warning("ITEM_BAG", item));
                else return new Failure("ITEM");
            }
        }

        if (target.Place(ready) is not var (box, index)) return new Failure("FULL");
        source.Remove();
        var (sourceBytes, targetBytes) = (source.Export(), target.Export());
        if (!target.Verify(targetBytes, (box, index, ready.Species)) || !source.Verify(sourceBytes, null)) return new Failure("UNEXPECTED");

        if (!dryRun)
        {
            File.WriteAllBytes(from.File + ".tmp", sourceBytes);
            File.WriteAllBytes(to.File + ".tmp", targetBytes);
            // Destino primeiro: uma queda entre as duas trocas duplica, nunca apaga.
            File.Move(to.File + ".tmp", to.File, true);
            File.Move(from.File + ".tmp", from.File, true);
        }
        return new Moved(GameInfo.Strings.Species[ready.Species], box, index, adapted, warnings.ToArray());
    }

    static bool ReturnToBag(SaveFile save, ushort item)
    {
        var bag = save.Inventory;
        foreach (var pouch in bag.Pouches)
        {
            if (!pouch.GetAllItems().Contains(item) || pouch.GiveItem(bag, item, 1) <= 0) continue;
            bag.CopyTo(save);
            return true;
        }
        return false;
    }

    // Gen 3: os dois últimos setores (e-Reader e gravações de batalha) costumam vir irregulares e o jogo os ignora.
    const int Gen3Extra = 0x1E000;

    static bool Healthy(SaveFile save) => save.ChecksumsValid
        || save is SAV3 && save.ChecksumInfo.Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .All(line => line.StartsWith("e-Reader") || line.StartsWith("Final extra"));

    static (int, int)? FreeSlot(SaveFile save, Slot wanted)
    {
        bool Free(int box, int index) => save.GetBoxSlotAtIndex(box, index).Species == 0 && !save.IsBoxSlotLocked(box, index);
        var first = Math.Clamp(wanted.Box, 0, save.BoxCount - 1);
        if (wanted.Index >= 0 && wanted.Index < save.BoxSlotCount && Free(first, wanted.Index)) return (first, wanted.Index);
        for (var step = 0; step < save.BoxCount; step++)
            for (var index = 0; index < save.BoxSlotCount; index++)
                if (Free((first + step) % save.BoxCount, index)) return ((first + step) % save.BoxCount, index);
        return null;
    }

    // A carta fica guardada em outra parte do save e se perderia.
    static bool HoldsMail(PKM pk) => pk.Format switch
    {
        2 => pk.HeldItem is 0x9E or (>= 0xB5 and <= 0xBD),
        3 => pk.HeldItem is >= 121 and <= 132,
        4 or 5 => pk.HeldItem is >= 137 and <= 148,
        _ => false,
    };
}
