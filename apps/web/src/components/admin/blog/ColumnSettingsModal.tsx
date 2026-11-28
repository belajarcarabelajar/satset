import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

/** All columns available for display in the blog post management table. */
const AVAILABLE_COLUMNS = [
    { id: 'title', label: 'Judul' },
    { id: 'status', label: 'Status' },
    { id: 'category', label: 'Kategori' },
    { id: 'word_count', label: 'Jumlah Kata' },
    { id: 'updated', label: 'Waktu Publikasi' },
];

/** Props for {@link ColumnSettingsModal}. */
interface ColumnSettingsModalProps {
    /** Controls dialog visibility. */
    open: boolean;
    /** Called when the dialog should open or close. */
    onOpenChange: (open: boolean) => void;
    /** IDs of the columns that are currently visible. */
    visibleColumns: string[];
    /** Called with the updated column ID array when the user toggles a column. */
    onChange: (columns: string[]) => void;
}

/**
 * Dialog for toggling which columns appear in the admin blog post table.
 *
 * Renders a checkbox per column.  The `title` column is always checked and
 * its checkbox is disabled to prevent hiding all columns.  Calls `onChange`
 * immediately on each toggle without requiring an explicit save action.
 *
 * @param props - See {@link ColumnSettingsModalProps}.
 */
export function ColumnSettingsModal({
    open,
    onOpenChange,
    visibleColumns,
    onChange,
}: ColumnSettingsModalProps) {
    const toggleColumn = (columnId: string) => {
        if (visibleColumns.includes(columnId)) {
            // Don't allow hiding all columns, at least keep title
            if (columnId === 'title') return;
            onChange(visibleColumns.filter(id => id !== columnId));
        } else {
            onChange([...visibleColumns, columnId]);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Pengaturan Kolom</DialogTitle>
                    <DialogDescription>
                        Pilih kolom yang ingin Anda tampilkan di daftar blog post.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    {AVAILABLE_COLUMNS.map((col) => (
                        <div key={col.id} className="flex items-center space-x-3">
                            <Checkbox
                                id={`col-${col.id}`}
                                checked={visibleColumns.includes(col.id)}
                                onCheckedChange={() => toggleColumn(col.id)}
                                disabled={col.id === 'title'}
                            />
                            <Label
                                htmlFor={`col-${col.id}`}
                                className={`text-sm font-medium leading-none cursor-pointer ${col.id === 'title' ? 'opacity-50' : ''}`}
                            >
                                {col.label}
                            </Label>
                        </div>
                    ))}
                </div>
                <DialogFooter>
                    <Button type="button" onClick={() => onOpenChange(false)}>
                        Tutup
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
