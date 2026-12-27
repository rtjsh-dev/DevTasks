'use client';

import { useAddTask } from '../tasks/add-task';
import { Button, Empty } from '../ui';

/** Shown instead of a view when there is nothing to list, with the way forward for each case. */
export function NoTasks({ filtered }: { filtered: boolean }) {
  const add = useAddTask();
  if (filtered) {
    return <Empty title="Nothing matches these filters">Change or clear the filters above to see more tasks.</Empty>;
  }
  return (
    <Empty
      title="Start with one thing"
      action={
        <Button variant="primary" onClick={() => add()}>
          Add task
        </Button>
      }
    >
      Add something you need to do today. If you keep a list in a spreadsheet, import it from the Table page.
    </Empty>
  );
}
