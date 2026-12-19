import {filterHistoryEntries, HistoryViewName, DeletedViewName} from './history_utils';

const entries = [
    {id: 'my-done', list: 'my', status: 'completed'},
    {id: 'my-deleted', list: 'my', status: 'deleted'},
    {id: 'in-done-accepted', list: 'in', status: 'completed', accepted: true},
    {id: 'in-declined', list: 'in', status: 'declined'},
    {id: 'out-done', list: 'out', status: 'completed'},
    {id: 'out-deleted', list: 'out', status: 'deleted'},
    {id: 'out-declined', list: 'out', status: 'declined'},
];

const ids = (list, view) => filterHistoryEntries(entries, list, view).map((e) => e.id);

describe('filterHistoryEntries', () => {
    it('shows own and accepted received todos in my history', () => {
        expect(ids('my', HistoryViewName)).toEqual(['my-done', 'in-done-accepted']);
        expect(ids('my', DeletedViewName)).toEqual(['my-deleted']);
    });

    it('filters received todos', () => {
        expect(ids('in', HistoryViewName)).toEqual(['in-done-accepted']);
        expect(ids('in', DeletedViewName)).toEqual(['in-declined']);
    });

    it('filters sent todos, including declined ones in deleted', () => {
        expect(ids('out', HistoryViewName)).toEqual(['out-done']);
        expect(ids('out', DeletedViewName)).toEqual(['out-deleted', 'out-declined']);
    });

    it('handles missing entries', () => {
        expect(filterHistoryEntries(null, 'my', HistoryViewName)).toEqual([]);
    });
});
