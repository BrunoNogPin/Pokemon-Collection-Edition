using PKHeX.Core;

/** Move um ou vários Pokémon entre dois arquivos (jogo ou caixas do launcher) ou dentro de um só. */
static class Mover
{
    const int PartySize = 6;
    const int MaxAtOnce = 210;

    /** Um arquivo aberto: um save ou as caixas do launcher. */
    internal sealed class Side(string file)
    {
        public readonly string File = file;
        public readonly Bank? Bank = Bank.Is(file) ? new Bank(file) : null;
        public readonly SaveFile? Save = Bank.Is(file) ? null : Reader.Open(file);
        readonly HashSet<int> touched = [];

        public PKM? Get(int box, int index)
        {
            if (Bank is not null) return Bank.Find(box, index) is { } mon ? Bank.Unpack(mon) : null;
            var inside = box == Reader.Party ? index >= 0 && index < Save!.PartyCount : box >= 0 && box < Save!.BoxCount && index >= 0 && index < Save.BoxSlotCount;
            if (!inside) return null;
            var pk = box == Reader.Party ? Save!.GetPartySlotAtIndex(index) : Save!.GetBoxSlotAtIndex(box, index);
            return pk.Species == 0 ? null : pk;
        }

        /** Let's Go: a equipe são casas das caixas; mexer numa delas mudaria a equipe. */
        public bool InParty(int box, int index) => Save is SAV7b save && box != Reader.Party && save.Blocks.Storage.IsParty(box * save.BoxSlotCount + index);
        public bool SharedParty => Save is SAV7b;

        /** O Reader mostra as caixas do Let's Go como uma só: daqui para a casa de verdade, e de volta. */
        public Slot Split(Slot slot) => Save is SAV7b && slot.Box >= 0 && slot.Index >= 0
            ? slot with { Box = slot.Index / Save.BoxSlotCount, Index = slot.Index % Save.BoxSlotCount } : slot;
        public Placed Join(Placed placed) => Save is SAV7b && placed.Box >= 0 ? placed with { Box = 0, Index = placed.Box * Save.BoxSlotCount + placed.Index } : placed;

        public bool Locked(int box, int index) => Save is not null && box != Reader.Party && Save.IsBoxSlotLocked(box, index);

        public void Remove(int box, int index)
        {
            if (Bank is not null) Bank.Remove(box, index);
            else if (box == Reader.Party) Save!.DeletePartySlot(index);
            else Save!.SetBoxSlotAtIndex(Save.BlankPKM, box, index, EntityImportSettings.None);
            touched.Add(box);
        }

        /** Grava numa casa. foreign: veio de outro arquivo, então o jogo o registra como recebido. register: só anota na Pokédex. */
        public void Set(PKM pk, int box, int index, bool foreign, bool fromParty, bool register = false)
        {
            touched.Add(box);
            if (Bank is not null) { Bank.Remove(box, index); Bank.Add(pk, box, index); return; }
            var settings = foreign ? default : register ? EntityImportSettings.FromFlags(EntityImportFlags.Dex) : EntityImportSettings.None;
            if (box != Reader.Party) { Save!.SetBoxSlotAtIndex(pk, box, index, settings); return; }
            // Nas caixas não há vida nem atributos calculados; quem já estava na equipe mantém os seus.
            if (!fromParty) pk.ResetPartyStats();
            Save!.SetPartySlotAtIndex(pk, index, settings);
        }

        /** Primeira vaga a partir de uma casa: o resto da caixa, o começo dela e então as outras caixas. */
        public (int Box, int Index)? Free(int box, int index)
        {
            if (Bank is not null) return Bank.FreeSlot(Math.Max(0, box), Math.Clamp(index, 0, Bank.BoxSize - 1));
            var (first, size) = (Math.Clamp(box, 0, Save!.BoxCount - 1), Save.BoxSlotCount);
            for (var step = 0; step < Save.BoxCount; step++)
                for (var slot = 0; slot < size; slot++)
                {
                    var (b, i) = ((first + step) % Save.BoxCount, (slot + (step == 0 ? Math.Clamp(index, 0, size - 1) : 0)) % size);
                    if (Get(b, i) is null && !Locked(b, i)) return (b, i);
                }
            return null;
        }

        /** Game Boy e Let's Go: a caixa é uma lista sem buracos. Fecha os vãos e corrige onde cada um ficou. */
        public void Compact(List<Placed> placed)
        {
            if (Save is SAV7b shared)
            {
                var size = shared.BoxSlotCount;
                var filled = Enumerable.Range(0, shared.BoxCount * size).Where(at => Get(at / size, at % size) is not null).ToList();
                for (var i = 0; i < placed.Count; i++)
                {
                    if (placed[i].Box == Reader.Party) continue;
                    var at = filled.IndexOf(placed[i].Box * size + placed[i].Index);
                    placed[i] = placed[i] with { Box = at / size, Index = at % size };
                }
                shared.Blocks.Storage.CompressStorage();
                return;
            }
            if (Save is not { Generation: <= 2 }) return;
            foreach (var box in touched.Where(box => box != Reader.Party))
            {
                var next = 0;
                for (var index = 0; index < Save.BoxSlotCount; index++)
                {
                    if (Get(box, index) is not { } pk) continue;
                    if (next != index)
                    {
                        Save.SetBoxSlotAtIndex(pk, box, next, EntityImportSettings.None);
                        Save.SetBoxSlotAtIndex(Save.BlankPKM, box, index, EntityImportSettings.None);
                        var at = placed.FindIndex(entry => entry.Box == box && entry.Index == index);
                        if (at >= 0) placed[at] = placed[at] with { Index = next };
                    }
                    next++;
                }
            }
        }

        /** Quantos de cada espécie: nada pode sumir nem se multiplicar. */
        public ushort[] Census() => Census(Save, Bank);
        static ushort[] Census(SaveFile? save, Bank? bank) => (bank is not null ? bank.Content.Mons.Select(mon => mon.Species)
            : save!.PartyData.Concat(save.BoxData).Select(pk => pk.Species).Where(species => species != 0)).Order().ToArray();

        public byte[] Export()
        {
            if (Bank is not null) return Bank.Export();
            var data = Save!.Write().ToArray();
            if (Save is SAV3 && data.Length >= 0x20000) System.IO.File.ReadAllBytes(File).AsSpan(Gen3Extra, 0x2000).CopyTo(data.AsSpan(Gen3Extra));
            return data;
        }

        /** Relê o resultado: tamanho, somas, todos os Pokémon e, em cada casa mexida, o certo. */
        public bool Verify(byte[] data, IEnumerable<(Placed At, ushort Species)> placed)
        {
            if (Bank is not null) return true; // Export já releu tudo
            if (data.Length != new FileInfo(File).Length || SaveUtil.GetSaveFile(data.ToArray(), File) is not { } check || !Healthy(check)) return false;
            return Census(check, null).SequenceEqual(Census()) && placed.All(entry =>
                (entry.At.Box == Reader.Party ? check.GetPartySlotAtIndex(entry.At.Index) : check.GetBoxSlotAtIndex(entry.At.Box, entry.At.Index)).Species == entry.Species);
        }
    }

    internal static string NameOf(PKM pk) => string.IsNullOrWhiteSpace(pk.Nickname) ? GameInfo.Strings.Species[pk.Species] : pk.Nickname;

    /** copy: o original fica onde está (trapaça). */
    public static object Move(Slot[] from, Slot to, bool confirmed, bool copy = false)
    {
        from = from.DistinctBy(slot => (slot.Box, slot.Index)).ToArray();
        if (from.Length is 0 or > MaxAtOnce || from.Any(slot => slot.File != from[0].File)) return new Failure("BAD_REQUEST");
        var same = Path.GetFullPath(from[0].File).Equals(Path.GetFullPath(to.File), StringComparison.OrdinalIgnoreCase);
        var source = new Side(from[0].File);
        var target = same ? source : new Side(to.File);
        foreach (var side in new[] { source, target })
        {
            if (side.Bank is null && side.Save is null) return new Failure("NO_SAVE");
            // Save com soma errada: melhor não mexer.
            if (side.Save is { } save && !Healthy(save)) return new Failure("SAVE_DAMAGED");
        }
        from = from.Select(source.Split).ToArray();
        to = target.Split(to);
        var toParty = to.Box == Reader.Party;
        if (toParty && target.Save is null) return new Failure("BAD_REQUEST");
        if (toParty && target.SharedParty || !copy && from.Any(slot => source.SharedParty && slot.Box == Reader.Party || source.InParty(slot.Box, slot.Index))
            || !copy && same && to.Index >= 0 && source.InParty(to.Box, to.Index)) return new Failure("PARTY_SHARED");
        var before = same ? source.Census() : source.Census().Concat(target.Census()).Order().ToArray();

        var taken = new List<(Slot Slot, PKM Pokemon)>();
        foreach (var slot in from)
        {
            // A tela pode estar desatualizada (o jogo gravou depois): confere antes de mover.
            if (source.Get(slot.Box, slot.Index) is not { } pk || pk.Species != slot.Species) return new Failure("CHANGED");
            if (!copy && source.Locked(slot.Box, slot.Index)) return new Failure("LOCKED", NameOf(pk));
            if (HoldsMail(pk) && source.Save is not null && !(same && (slot.Box == Reader.Party) == toParty)) return new Failure("HOLDS_MAIL", NameOf(pk));
            taken.Add((slot, pk));
        }
        // Johto guarda as cartas pela posição na equipe: mudar a ordem as trocaria de dono.
        foreach (var (side, party) in new[] { (source, from.Any(slot => slot.Box == Reader.Party)), (target, toParty) })
            if (party && side.Save is SAV2 johto && johto.PartyData.FirstOrDefault(HoldsMail) is { } holder) return new Failure("HOLDS_MAIL", NameOf(holder));

        if (copy) before = before.Concat(taken.Select(entry => entry.Pokemon.Species)).Order().ToArray();
        var warnings = new List<Warning>();
        var adapted = false;
        var placed = new List<Placed>();
        string? swapped = null;
        var other = same && !copy && taken.Count == 1 && to.Index >= 0 ? source.Get(to.Box, to.Index) : null;
        if (other is not null)
        {
            // Largar em cima de outro, no mesmo lugar: os dois trocam de casa.
            var (slot, pk) = taken[0];
            if (slot.Box == to.Box && slot.Index == to.Index) return new Failure("BAD_REQUEST");
            if (source.Locked(to.Box, to.Index)) return new Failure("LOCKED", NameOf(other));
            var (left, right) = (slot.Box == Reader.Party, toParty);
            if (left != right && HoldsMail(other)) return new Failure("HOLDS_MAIL", NameOf(other));
            source.Set(pk, to.Box, to.Index, false, left);
            source.Set(other, slot.Box, slot.Index, false, right);
            swapped = NameOf(other);
            placed.Add(new Placed(NameOf(pk), to.Box, to.Index));
            placed.Add(new Placed(swapped, slot.Box, slot.Index));
        }
        else
        {
            // Primeiro tira todos (a equipe de trás para a frente, porque ela se fecha), depois coloca em ordem.
            foreach (var (slot, _) in copy ? [] : taken.OrderByDescending(entry => entry.Slot.Index).ToArray()) source.Remove(slot.Box, slot.Index);
            if (toParty && target.Save!.PartyCount + taken.Count > PartySize) return new Failure("PARTY_FULL");
            var (box, index) = (to.Box, Math.Max(0, to.Index));
            foreach (var (slot, pk) in taken)
            {
                var ready = pk;
                if (!same && target.Save is { } destination)
                {
                    var notes = new List<Warning>();
                    var result = Adapter.Convert(pk, destination, notes, out var changed);
                    if (result.Error is not null) return new Failure(result.Error, NameOf(pk));
                    ready = result.Pokemon!;
                    adapted |= changed;
                    if (pk.Format > 1 && pk.HeldItem > 0 && ready.HeldItem == 0)
                    {
                        var item = GameInfo.Strings.GetItemStrings(pk.Context)[pk.HeldItem];
                        // Cristal Z equipado é só uma cópia: o original nunca sai da mochila.
                        if (pk.Format == 7 && GameInfo.GetStrings("en").GetItemStrings(pk.Context)[pk.HeldItem].EndsWith("ium Z")) { }
                        else if (source.Save is null || copy) notes.Add(new Warning("ITEM_LOST", item));
                        else if (ReturnToBag(source.Save, (ushort)pk.HeldItem)) notes.Add(new Warning("ITEM_BAG", item));
                        else return new Failure("ITEM", NameOf(pk));
                    }
                    warnings.AddRange(notes.Select(note => note with { Pokemon = NameOf(pk) }));
                }
                if (toParty) index = target.Save!.PartyCount;
                else if (target.Free(box, index) is { } free) (box, index) = free;
                else return new Failure("FULL");
                target.Set(ready, box, index, !same, slot.Box == Reader.Party && same);
                placed.Add(new Placed(NameOf(ready), box, index));
            }
        }
        foreach (var side in new[] { source, target })
            if (side.Save is { } save && !save.PartyData.Any(pk => pk.Species != 0 && !pk.IsEgg)) return new Failure("LAST_IN_PARTY");
        target.Compact(placed);
        if (!same && !copy) source.Compact([]);

        var after = same ? source.Census() : source.Census().Concat(target.Census()).Order().ToArray();
        if (!before.SequenceEqual(after)) return new Failure("UNEXPECTED", "censo");
        var checks = placed.Select(at => (at, target.Get(at.Box, at.Index)?.Species ?? 0)).ToArray();
        var targetBytes = target.Export();
        if (!target.Verify(targetBytes, checks)) return new Failure("UNEXPECTED", "destino");
        var sourceBytes = same || copy ? null : source.Export();
        if (sourceBytes is not null && !source.Verify(sourceBytes, [])) return new Failure("UNEXPECTED", "origem");
        if (!confirmed && (adapted || warnings.Count > 0)) return new Moved(placed.Select(target.Join).ToArray(), swapped, adapted, warnings.ToArray(), true);

        File.WriteAllBytes(target.File + ".tmp", targetBytes);
        if (sourceBytes is not null) File.WriteAllBytes(source.File + ".tmp", sourceBytes);
        // Destino primeiro: uma queda entre as duas trocas duplica, nunca apaga.
        File.Move(target.File + ".tmp", target.File, true);
        if (sourceBytes is not null) File.Move(source.File + ".tmp", source.File, true);
        var views = new[] { source.File, target.File }.Distinct().Select(file => Reader.Read(file, true)).ToArray();
        return new Moved(placed.Select(target.Join).ToArray(), swapped, adapted, warnings.ToArray(), false, views.OfType<Card>().ToArray(), views.OfType<BankView>().FirstOrDefault());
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

    public static bool Healthy(SaveFile save) => save.ChecksumsValid
        || save is SAV3 && save.ChecksumInfo.Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .All(line => line.StartsWith("e-Reader") || line.StartsWith("Final extra"));

    // A carta fica guardada em outra parte do save e se perderia.
    public static bool HoldsMail(PKM pk) => pk.Format switch
    {
        2 => pk.HeldItem is 0x9E or (>= 0xB5 and <= 0xBD),
        3 => pk.HeldItem is >= 121 and <= 132,
        4 or 5 => pk.HeldItem is >= 137 and <= 148,
        _ => false,
    };
}
