import { useEffect, useState } from 'react';
import { Check, Mic, Plus, Send, Square, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAudioRecorder } from '@/src/hooks/useAudioRecorder';
import {
  useAiConversationsQuery,
  useAiMessagesQuery,
  useAiMutations,
} from '@/src/hooks/useProductivityQueries';
import type { ProposedAiAction } from '@/src/types';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';

interface AiCoachPageProps {
  pendingPrompt?: string | null;
  onClearPendingPrompt?: () => void;
  initialConversationId?: string | null;
  onClearInitialConversationId?: () => void;
}

const STARTER_PROMPTS = [
  { label: 'Free time tomorrow?', prompt: 'When am I free tomorrow?' },
  {
    label: 'Plan my evening',
    prompt: 'Plan my remaining evening with DSA and DBMS.',
  },
  {
    label: 'Why do I procrastinate?',
    prompt: 'Why do I keep postponing long study blocks?',
  },
  {
    label: 'Analyze my 14 days',
    prompt: 'Analyze my productivity over the last 14 days.',
  },
  {
    label: 'Break down a goal',
    prompt: 'Break down learning TypeScript into manageable tasks.',
  },
];

export function AiCoachPage({
  pendingPrompt,
  onClearPendingPrompt,
  initialConversationId,
  onClearInitialConversationId,
}: AiCoachPageProps) {
  const { data: conversations = [] } = useAiConversationsQuery();
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [input, setInput] = useState('');

  const activeConvId = selectedConvId ?? conversations[0]?._id ?? null;

  const { data: messages = [], isLoading: messagesLoading } =
    useAiMessagesQuery(activeConvId);
  const { sendMessage, sendVoice, createConversation, applyAction, applyAllActions } =
    useAiMutations();
  const {
    isRecording,
    elapsedSeconds,
    livePreview,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useAudioRecorder();

  const isBusy = sendMessage.isPending || sendVoice.isPending;

  useEffect(() => {
    if (initialConversationId) {
      setSelectedConvId(initialConversationId);
      onClearInitialConversationId?.();
    }
  }, [initialConversationId, onClearInitialConversationId]);

  useEffect(() => {
    if (pendingPrompt) {
      void handleSend(pendingPrompt);
      onClearPendingPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  async function handleSend(textToSend?: string) {
    const content = (textToSend ?? input).trim();
    if (!content) return;
    if (!textToSend) setInput('');

    try {
      const res = await sendMessage.mutateAsync({
        message: content,
        conversationId: activeConvId || undefined,
      });
      if (!selectedConvId) {
        setSelectedConvId(res.conversationId);
      }
    } catch (err) {
      toast.error((err as Error).message || 'Coach request failed');
    }
  }

  async function handleToggleVoice() {
    if (!isRecording) {
      try {
        await startRecording();
      } catch (err) {
        toast.error((err as Error).message || 'Could not start voice recording');
      }
      return;
    }

    const recorded = await stopRecording();
    if (!recorded || (!recorded.audioBase64 && !recorded.transcriptHint)) {
      toast.info('No audio was captured.');
      return;
    }

    try {
      const res = await sendVoice.mutateAsync({
        audioBase64: recorded.audioBase64,
        mimeType: recorded.mimeType,
        transcript: recorded.transcriptHint,
        conversationId: activeConvId || undefined,
      });
      if (!selectedConvId) {
        setSelectedConvId(res.conversationId);
      }
      toast.success(`Heard: "${res.transcript}"`);
    } catch (err) {
      toast.error((err as Error).message || 'Voice interpretation failed');
    }
  }

  async function handleNewThread() {
    try {
      const res = await createConversation.mutateAsync('New Coaching Session');
      setSelectedConvId(res.conversation._id);
    } catch (err) {
      toast.error((err as Error).message || 'Could not start conversation');
    }
  }

  async function handleActionDecision(
    messageId: string,
    action: ProposedAiAction,
    dismiss: boolean
  ) {
    try {
      await applyAction.mutateAsync({
        messageId,
        actionId: action.actionId,
        dismiss,
      });
      toast.success(
        dismiss ? 'Proposal dismissed' : `Applied: ${action.summary}`
      );
    } catch (err) {
      toast.error((err as Error).message || 'Could not apply action');
    }
  }

  async function handleApplyAllActions(messageId: string) {
    try {
      const res = await applyAllActions.mutateAsync({ messageId });
      if (res.errors && res.errors.length > 0) {
        toast.warning(
          `Applied ${res.appliedCount} action(s), with 1 issue: ${res.errors[0]}`
        );
      } else {
        toast.success(`Applied all ${res.appliedCount} proposed changes`);
      }
    } catch (err) {
      toast.error((err as Error).message || 'Could not apply proposed changes');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Conversation Threads Sidebar (3 cols) */}
      <Card className="lg:col-span-3">
        <CardContent className="p-6 space-y-4">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleNewThread}
          >
            <Plus className="h-4 w-4" />
            <span>New Session</span>
          </Button>

          <div className="space-y-1">
            <p className="text-xs font-medium text-zinc-500 pb-1">
              Recent Threads
            </p>
            {conversations.length === 0 ? (
              <p className="text-xs text-zinc-400 py-2">
                No previous sessions.
              </p>
            ) : (
              conversations.map((conv) => (
                <button
                  key={conv._id}
                  type="button"
                  onClick={() => setSelectedConvId(conv._id)}
                  className={`w-full text-left rounded-lg px-3 py-2 text-xs font-medium transition-colors truncate cursor-pointer ${
                    activeConvId === conv._id
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  {conv.title}
                </button>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Main Coaching Studio (9 cols) */}
      <Card className="lg:col-span-9">
        <CardContent className="p-6 flex flex-col min-h-[560px] justify-between gap-6">
          <div className="space-y-6">
            {/* Quick Starter Prompts */}
            <div className="space-y-2 border-b border-zinc-100 pb-4">
              <p className="text-xs font-medium text-zinc-500">
                Try a context-aware coaching or planning prompt
              </p>
              <div className="flex flex-wrap gap-2">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSend(item.prompt)}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Messages */}
            <div className="space-y-5 max-h-[420px] overflow-y-auto pr-1">
              {messagesLoading ? (
                <div className="space-y-3">
                  <div className="h-16 rounded-lg bg-zinc-100 animate-pulse" />
                  <div className="h-24 rounded-lg bg-zinc-100 animate-pulse" />
                </div>
              ) : messages.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-medium text-zinc-900">
                    Start a coaching conversation
                  </p>
                  <p className="text-xs text-zinc-500 max-w-md mx-auto">
                    Zenith inspects only the relevant deterministic schedule,
                    task, or analytics slice for your question—and asks for your
                    confirmation before modifying any records.
                  </p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg._id}
                    className={`flex flex-col ${
                      msg.role === 'USER' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'USER'
                          ? 'bg-zinc-900 text-white'
                          : 'bg-zinc-100/75 text-zinc-900'
                      }`}
                    >
                      {msg.role === 'USER' && msg.intent === 'VOICE' && (
                        <p className="text-[11px] font-medium text-zinc-300 mb-1">
                          Voice transcript
                        </p>
                      )}
                      {msg.role === 'ASSISTANT' && (
                        <p className="text-[11px] font-medium text-zinc-500 mb-1">
                          Zenith Coach ·{' '}
                          {msg.responseType.replace('_', ' ')}
                        </p>
                      )}
                      <p>{msg.content}</p>
                    </div>

                    {/* Proposed Actions Requiring Explicit User Confirmation */}
                    {msg.role === 'ASSISTANT' &&
                      msg.actions &&
                      msg.actions.length > 0 && (() => {
                        const pendingCount = msg.actions.filter(
                          (a) => !a.applied && !a.dismissed
                        ).length;

                        return (
                          <div className="mt-3 w-full max-w-2xl space-y-2.5">
                            {pendingCount > 1 && (
                              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5">
                                <span className="text-xs font-medium text-zinc-600">
                                  {pendingCount} coordinated changes proposed
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={
                                    applyAction.isPending ||
                                    applyAllActions.isPending
                                  }
                                  onClick={() =>
                                    void handleApplyAllActions(msg._id)
                                  }
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Confirm & Apply All ({pendingCount})</span>
                                </Button>
                              </div>
                            )}

                            {msg.actions.map((action) => (
                              <div
                                key={action.actionId}
                                className="rounded-xl border border-zinc-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <p className="text-xs font-medium text-zinc-500">
                                    Proposed Action ·{' '}
                                    {action.action.replace(/_/g, ' ')}
                                  </p>
                                  <p className="text-sm font-medium text-zinc-900">
                                    {action.summary}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {action.applied ? (
                                    <span className="text-xs font-medium text-emerald-700">
                                      Confirmed & Applied
                                    </span>
                                  ) : action.dismissed ? (
                                    <span className="text-xs text-zinc-400">
                                      Dismissed
                                    </span>
                                  ) : (
                                    <>
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled={
                                          applyAction.isPending ||
                                          applyAllActions.isPending
                                        }
                                        onClick={() =>
                                          handleActionDecision(
                                            msg._id,
                                            action,
                                            false
                                          )
                                        }
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                        <span>Confirm & Apply</span>
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={
                                          applyAction.isPending ||
                                          applyAllActions.isPending
                                        }
                                        onClick={() =>
                                          handleActionDecision(
                                            msg._id,
                                            action,
                                            true
                                          )
                                        }
                                      >
                                        <X className="h-3.5 w-3.5" />
                                        <span>Dismiss</span>
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                  </div>
                ))
              )}

              {isBusy && (
                <div className="rounded-xl bg-zinc-50 border border-zinc-200 px-4 py-3 text-sm text-zinc-500 max-w-md">
                  {sendVoice.isPending
                    ? 'Listening & interpreting your voice request…'
                    : 'Analyzing relevant schedule & productivity context…'}
                </div>
              )}
            </div>
          </div>

          {/* Voice Recording Banner & Chat Input */}
          <div className="space-y-3 pt-4 border-t border-zinc-200">
            {isRecording && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs text-red-800">
                <div className="min-w-0 flex-1">
                  <span className="font-medium font-mono tabular-nums">
                    Listening ({Math.floor(elapsedSeconds / 60)}:
                    {String(elapsedSeconds % 60).padStart(2, '0')})
                  </span>
                  {livePreview ? (
                    <span className="ml-2 text-red-700 truncate">
                      “{livePreview}”
                    </span>
                  ) : (
                    <span className="ml-2 text-red-600">
                      Speak naturally, then tap Stop to interpret.
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={cancelRecording}
                >
                  Cancel
                </Button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="flex items-center gap-3"
            >
              <Button
                type="button"
                variant={isRecording ? 'destructive' : 'outline'}
                size="icon"
                onClick={() => void handleToggleVoice()}
                disabled={isBusy}
                aria-label={isRecording ? 'Stop voice recording' : 'Start voice input'}
                title={isRecording ? 'Stop & interpret' : 'Speak to Zenith Coach'}
              >
                {isRecording ? (
                  <Square className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </Button>
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type or tap the mic to speak to Zenith Coach…"
                aria-label="Message AI Coach"
                disabled={isBusy || isRecording}
              />
              <Button
                type="submit"
                disabled={isBusy || isRecording || !input.trim()}
              >
                <Send className="h-4 w-4" />
                <span>Send</span>
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
