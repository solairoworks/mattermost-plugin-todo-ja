// Added in this fork: edit state of the due date, due time and rank of a task.

import {useEffect, useState} from 'react';

import {getTaskMeta} from '../../task_meta';

// useTaskMeta returns the saved meta of the issue, the meta being edited and its setter. The
// edited meta follows the saved one when the issue is refreshed.
export default function useTaskMeta(issue) {
    const saved = getTaskMeta(issue);
    const [meta, setMeta] = useState(saved);

    useEffect(() => {
        setMeta({dueDate: saved.dueDate, dueTime: saved.dueTime, rank: saved.rank});
    }, [saved.dueDate, saved.dueTime, saved.rank]);

    return [saved, meta, setMeta];
}
