// Added in this fork: loads the number of open tasks of the people shown in the assignee modal.

import {useCallback, useEffect, useRef, useState} from 'react';

import {createTaskCountLoader} from '../../task_counts';

// useTaskCounts returns the numbers known so far, {userID: {total, pending, ranks, due}}, and a
// loadOptions that searches like searchUsers and then asks for the numbers without holding back the people
// found. The numbers are kept as long as the modal is open. selected are the people chosen before.
export function useTaskCounts(searchUsers, fetchTaskCounts, selected) {
    const [counts, setCounts] = useState({});
    const [load] = useState(() => {
        const merge = (more) => (known) => ({...known, ...more});
        return createTaskCountLoader(fetchTaskCounts, (more) => setCounts(merge(more)));
    });

    const initial = useRef(selected);
    useEffect(() => {
        load(initial.current);
    }, [load]);

    const loadOptions = useCallback(async (input) => {
        const users = await searchUsers(input);
        load(users);
        return users;
    }, [searchUsers, load]);

    return {counts, loadOptions};
}
