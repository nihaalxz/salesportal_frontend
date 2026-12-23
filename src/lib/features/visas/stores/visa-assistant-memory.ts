import { writable } from 'svelte/store';
import { authState } from '$lib/auth/session';
import type { VisaAssistantChatResponse } from '../api/visa-assistant-api';

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAtIso: string;
  response?: VisaAssistantChatResponse;
}

interface AssistantMemoryState {
  ownerUserId: number | null;
  messages: AssistantChatMessage[];
}

// Strictly volatile RAM-only store: NEVER written to localStorage, sessionStorage, or any persistent storage.
const initialState: AssistantMemoryState = {
  ownerUserId: null,
  messages: []
};

export const visaAssistantMemory = writable<AssistantMemoryState>(initialState);

// Automatically purge ephemeral conversation memory on logout, session expiry, or user account switch.
authState.subscribe((session) => {
  const nextUserId = session.isAuthenticated && session.user ? session.user.id : null;
  visaAssistantMemory.update((state) => {
    if (!session.isAuthenticated || nextUserId === null) {
      return { ownerUserId: null, messages: [] };
    }
    if (state.ownerUserId !== null && state.ownerUserId !== nextUserId) {
      return { ownerUserId: nextUserId, messages: [] };
    }
    return { ...state, ownerUserId: nextUserId };
  });
});

export function appendAssistantMessage(msg: AssistantChatMessage): void {
  visaAssistantMemory.update((state) => ({
    ...state,
    messages: [...state.messages.slice(-29), msg]
  }));
}

export function clearAssistantMemory(): void {
  visaAssistantMemory.update((state) => ({
    ...state,
    messages: []
  }));
}
