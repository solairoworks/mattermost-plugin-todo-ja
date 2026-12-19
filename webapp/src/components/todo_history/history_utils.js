export const HistoryViewName = 'history';
export const DeletedViewName = 'deleted';

// filterHistoryEntries returns the entries of the given list ('my', 'in' or 'out') and view
// ('history' for completed todos, 'deleted' for deleted / declined todos).
export function filterHistoryEntries(entries, list, view) {
    return (entries || []).filter((entry) => {
        const inList = entry.list === list || (list === 'my' && entry.list === 'in' && entry.accepted);
        if (!inList) {
            return false;
        }
        if (view === HistoryViewName) {
            return entry.status === 'completed';
        }
        return entry.status === 'deleted' || entry.status === 'declined';
    });
}
