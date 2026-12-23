import { createContext, useContext } from 'react';
import type { Action } from '@tarok/engine';
import { send } from './net';

/** Was der Tisch auslösen kann. Normal geht alles an den Server, im Tutorial an einen Tisch im Browser. */
export interface TableActions {
  act(action: Action): void;
  next(): void;
  leave(): void;
  emote(text: string): void;
}

export const serverActions: TableActions = {
  act: (action) => send({ t: 'action', action }),
  next: () => send({ t: 'next' }),
  leave: () => send({ t: 'leave' }),
  emote: (text) => send({ t: 'emote', text }),
};

export const ActionsContext = createContext<TableActions>(serverActions);
export const useActions = () => useContext(ActionsContext);
