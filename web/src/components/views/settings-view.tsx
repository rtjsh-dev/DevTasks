'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, ApiError, messageOf, openFresh } from '@/lib/api';
import { MODE_LABELS, MODES } from '@/lib/focus';
import { useMe } from '@/lib/queries';
import type { Me } from '@/lib/types';
import { Dialog } from '../dialog';
import { CsvTools } from '../tasks/csv-tools';
import { TimeZoneOptions } from '../time-zone-options';
import { useToast } from '../toast';
import { Button, Checkbox, Notice, PageHeader, Panel, SelectField, TextField } from '../ui';

function useSaveProfile() {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: object) => api<Me>('/me', { method: 'PATCH', body }),
    onSuccess: (me) => {
      client.setQueryData(['me'], me);
      void client.invalidateQueries({ queryKey: ['reminders'] });
      void client.invalidateQueries({ queryKey: ['analytics'] });
      void client.invalidateQueries({ queryKey: ['focus'] });
      toast({ text: 'Settings saved.' });
    },
  });
}

function ProfilePanel() {
  const { user } = useMe();
  const save = useSaveProfile();
  const errors = save.error instanceof ApiError ? save.error.fields : {};
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate(Object.fromEntries(new FormData(event.currentTarget)));
  };
  return (
    <Panel title="Profile">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField label="Name" name="name" required maxLength={80} autoComplete="name" defaultValue={user.name} error={errors.name} />
        <SelectField label="Time zone" name="timeZone" hint="Today and your reminders follow this." defaultValue={user.timeZone} error={errors.timeZone}>
          <TimeZoneOptions current={user.timeZone} />
        </SelectField>
        {save.error && !Object.keys(errors).length && <Notice tone="error">{messageOf(save.error)}</Notice>}
        <Button type="submit" variant="primary" busy={save.isPending} className="self-start">
          Save profile
        </Button>
      </form>
    </Panel>
  );
}

function FocusPanel() {
  const { timer } = useMe().user;
  const save = useSaveProfile();
  const errors = save.error instanceof ApiError ? save.error.fields : {};
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const lengths = Object.fromEntries(MODES.map((mode) => [mode, Number(data.get(mode))]));
    save.mutate({ timer: { ...lengths, sound: data.has('sound'), autoStart: data.has('autoStart') } });
  };
  return (
    <Panel title="Focus timer">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {MODES.map((mode) => (
            <TextField key={mode} label={`${MODE_LABELS[mode]}, minutes`} name={mode} type="number" inputMode="numeric" required min={1} max={180} defaultValue={timer[mode]} error={errors[`timer.${mode}`]} />
          ))}
        </div>
        <div>
          <Checkbox name="sound" defaultChecked={timer.sound}>
            Play a sound at the end
          </Checkbox>
          <Checkbox name="autoStart" defaultChecked={timer.autoStart}>
            Start the next session or break by itself
          </Checkbox>
        </div>
        {save.error && !Object.keys(errors).length && <Notice tone="error">{messageOf(save.error)}</Notice>}
        <Button type="submit" variant="primary" busy={save.isPending} className="self-start">
          Save focus settings
        </Button>
      </form>
    </Panel>
  );
}

const LEAD_DAYS = [0, 1, 2, 3, 5, 7];
const LEAD_MINUTES = [0, 5, 15, 30, 60, 1440];
const WAITING_DAYS = [1, 2, 3, 5, 7, 14];
/** The current choice is always listed, even if it was set through the API. */
const withCurrent = (options: number[], current: number) => [...new Set([...options, current])].sort((a, b) => a - b);
const leadName = (minutes: number) => {
  if (minutes === 0) return 'At the start time';
  if (minutes === 60) return '1 hour before';
  if (minutes === 1440) return '1 day before';
  return `${minutes} minutes before`;
};

function RemindersPanel() {
  const { user } = useMe();
  const { prefs } = user;
  const save = useSaveProfile();
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save.mutate({
      prefs: {
        inAppReminders: data.has('inAppReminders'),
        emailReminders: data.has('emailReminders'),
        deadlineLeadDays: Number(data.get('deadlineLeadDays')),
        startLeadMinutes: Number(data.get('startLeadMinutes')),
        waitingDays: Number(data.get('waitingDays')),
      },
    });
  };
  return (
    <Panel title="Reminders">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <Checkbox name="inAppReminders" defaultChecked={prefs.inAppReminders}>
            Show reminders under the bell
          </Checkbox>
          <Checkbox name="emailReminders" defaultChecked={prefs.emailReminders}>
            Email reminders to {user.email}
          </Checkbox>
        </div>
        <SelectField label="Due dates" name="deadlineLeadDays" defaultValue={prefs.deadlineLeadDays}>
          {withCurrent(LEAD_DAYS, prefs.deadlineLeadDays).map((days) => (
            <option key={days} value={days}>
              {days === 0 ? 'At 9:00 on the day' : `At 9:00, ${days} ${days === 1 ? 'day' : 'days'} before`}
            </option>
          ))}
        </SelectField>
        <SelectField label="Start times" name="startLeadMinutes" defaultValue={prefs.startLeadMinutes}>
          {withCurrent(LEAD_MINUTES, prefs.startLeadMinutes).map((minutes) => (
            <option key={minutes} value={minutes}>
              {leadName(minutes)}
            </option>
          ))}
        </SelectField>
        <SelectField label="Tasks you are waiting on" name="waitingDays" defaultValue={prefs.waitingDays}>
          {withCurrent(WAITING_DAYS, prefs.waitingDays).map((days) => (
            <option key={days} value={days}>
              Remind me after {days} {days === 1 ? 'day' : 'days'} in Waiting
            </option>
          ))}
        </SelectField>
        {save.error && <Notice tone="error">{messageOf(save.error)}</Notice>}
        <Button type="submit" variant="primary" busy={save.isPending} className="self-start">
          Save reminder settings
        </Button>
      </form>
    </Panel>
  );
}

function DeletePanel() {
  const { user, hasPassword } = useMe();
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: (proof: object) => api('/me', { method: 'DELETE', body: proof }),
    onSuccess: () => openFresh('/'),
  });
  const errors = remove.error instanceof ApiError ? remove.error.fields : {};
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    remove.mutate(Object.fromEntries(new FormData(event.currentTarget)));
  };
  return (
    <Panel title="Delete account">
      <p className="mb-4 max-w-prose text-muted">This removes your profile, tasks, reminders and notifications for good. Export your tasks first if you may want them later.</p>
      <Button onClick={() => setOpen(true)}>Delete account</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete your account?" description="All of your data is removed right away. This cannot be undone.">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {hasPassword && <TextField label="Your password" name="password" type="password" required autoComplete="current-password" error={errors.password} />}
          {!hasPassword && <TextField label="Your email, to confirm" name="email" type="email" required autoComplete="off" hint={`Type ${user.email}`} error={errors.email} />}
          {remove.error && !Object.keys(errors).length && <Notice tone="error">{messageOf(remove.error)}</Notice>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="submit" variant="danger" busy={remove.isPending}>
              Delete account
            </Button>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      </Dialog>
    </Panel>
  );
}

export function SettingsView() {
  return (
    <>
      <PageHeader title="Settings" />
      <div className="flex flex-col gap-4">
        <ProfilePanel />
        <RemindersPanel />
        <FocusPanel />
        <Panel title="Your data">
          <p className="mb-4 max-w-prose text-muted">Move tasks in or out as a CSV file, which opens in any spreadsheet.</p>
          <div className="flex flex-wrap gap-2">
            <CsvTools />
          </div>
        </Panel>
        <DeletePanel />
      </div>
    </>
  );
}
