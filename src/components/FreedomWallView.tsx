import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CornerDownRight,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { isCloudSyncReady } from '../lib/cloudStore';
import { signInWithGoogle } from '../lib/firebase';
import type {
  DriverProfile,
  FreedomWallPost,
  FreedomWallTopic,
  StudentProfile,
} from '../types';

interface FreedomWallViewProps {
  student: StudentProfile | DriverProfile | null;
  posts: FreedomWallPost[];
  prefillMessage?: string | null;
  onClearPrefill?: () => void;
  onCreatePost: (input: {
    topic: FreedomWallTopic;
    content: string;
    isAnonymous: boolean;
  }) => Promise<{ synced: boolean }>;
  onReplyPost: (
    postId: string,
    input: { content: string; isAnonymous: boolean }
  ) => Promise<{ synced: boolean }>;
  onDeletePost: (postId: string) => Promise<void>;
  onDeleteReply: (postId: string, replyId: string) => Promise<void>;
  onRefreshWall: () => Promise<void>;
  onGoToAccount: () => void;
}

const TOPICS: Array<'All' | FreedomWallTopic> = [
  'All',
  'General',
  'Commute Tips',
  'Fare Check',
  'Shoutout',
];

const COMPOSER_TOPICS: FreedomWallTopic[] = ['General', 'Commute Tips', 'Fare Check', 'Shoutout'];

function getInitials(name: string, isAnonymous: boolean): string {
  if (isAnonymous) return 'BC';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAccountSubtitle(account: StudentProfile | DriverProfile): string {
  if ('schoolName' in account) return account.schoolName;
  return `Tricycle Driver${account.todaName ? ` · ${account.todaName}` : ` · ${account.plateNumber}`}`;
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

export const FreedomWallView: React.FC<FreedomWallViewProps> = ({
  student,
  posts,
  prefillMessage,
  onClearPrefill,
  onCreatePost,
  onReplyPost,
  onDeletePost,
  onDeleteReply,
  onRefreshWall,
  onGoToAccount,
}) => {
  const [topic, setTopic] = useState<FreedomWallTopic>('General');
  const [content, setContent] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cloudReady, setCloudReady] = useState(() => isCloudSyncReady());
  const [topicFilter, setTopicFilter] = useState<'All' | FreedomWallTopic>('All');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyAnonymous, setReplyAnonymous] = useState<Record<string, boolean>>({});
  const [sendingReplyFor, setSendingReplyFor] = useState<string | null>(null);
  const [replyErrorFor, setReplyErrorFor] = useState<Record<string, string>>({});

  useEffect(() => {
    if (prefillMessage) {
      setTopic('Fare Check');
      setContent(prefillMessage);
      onClearPrefill?.();
    }
  }, [prefillMessage, onClearPrefill]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (navigator.onLine) {
        void onRefreshWall();
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [onRefreshWall]);

  const filteredPosts = useMemo(() => {
    if (topicFilter === 'All') return posts;
    return posts.filter((p) => p.topic === topicFilter);
  }, [posts, topicFilter]);

  const handleConnectGoogleOnline = async () => {
    setFeedback(null);
    try {
      await signInWithGoogle();
      setCloudReady(true);
      await onRefreshWall();
      setFeedback({
        type: 'success',
        message: 'Connected live online Freedom Wall sync via Google.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Google sign-in was cancelled.',
      });
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!student) {
      setFeedback({
        type: 'error',
        message: 'Please create or sign in to an account to post on the Freedom Wall.',
      });
      return;
    }
    if (!content.trim()) {
      setFeedback({ type: 'error', message: 'Write a thought or message first.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await onCreatePost({
        topic,
        content: content.trim(),
        isAnonymous,
      });
      setContent('');
      setFeedback({
        type: 'success',
        message: res.synced
          ? 'Your post is now live on the online Freedom Wall!'
          : 'Saved offline — your post will sync publicly as soon as online.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not publish your post.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    const draft = (replyDrafts[postId] || '').trim();
    if (!student) {
      onGoToAccount();
      return;
    }
    if (!draft) {
      setReplyErrorFor((prev) => ({ ...prev, [postId]: 'Please write a reply first.' }));
      return;
    }

    setSendingReplyFor(postId);
    setReplyErrorFor((prev) => {
      const copy = { ...prev };
      delete copy[postId];
      return copy;
    });

    try {
      await onReplyPost(postId, {
        content: draft,
        isAnonymous: Boolean(replyAnonymous[postId]),
      });
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      setReplyErrorFor((prev) => ({
        ...prev,
        [postId]: err instanceof Error ? err.message : 'Unable to send reply.',
      }));
    } finally {
      setSendingReplyFor(null);
    }
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshWall();
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeletePostClick = async (postId: string) => {
    setFeedback(null);
    try {
      await onDeletePost(postId);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete post.',
      });
    }
  };

  const handleDeleteReplyClick = async (postId: string, replyId: string) => {
    try {
      await onDeleteReply(postId, replyId);
    } catch (err) {
      setReplyErrorFor((prev) => ({
        ...prev,
        [postId]: err instanceof Error ? err.message : 'Unable to delete reply.',
      }));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-5 sm:px-6 text-white">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-teal-200 shrink-0" />
            <h1 className="text-xl font-bold tracking-tight">Community Freedom Wall</h1>
          </div>
          <p className="text-xs sm:text-sm text-teal-100 mt-1">
            Online public board for Bulan commuters &amp; drivers. Share tips, fare checks, and
            reply across devices.
          </p>
          <svg
            viewBox="0 0 400 24"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 w-full h-5 text-white fill-current"
            aria-hidden="true"
          >
            <path d="M0,24 Q200,0 400,24 L400,24 L0,24 Z" />
          </svg>
        </div>

        <div className="p-5 sm:p-6 pt-3 space-y-4">
          {!cloudReady && navigator.onLine && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-slate-900">Sync online across devices:</span>{' '}
                connect Google to view &amp; post live updates anywhere.
              </div>
              <button
                type="button"
                onClick={() => void handleConnectGoogleOnline()}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-teal-300 text-teal-900 hover:bg-teal-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <Cloud className="w-3.5 h-3.5 text-teal-700" />
                Connect Google
              </button>
            </div>
          )}

          {!student ? (
            <div className="rounded-2xl bg-teal-50/70 border border-teal-200 p-5 space-y-3 text-center">
              <div className="w-11 h-11 mx-auto rounded-full bg-gradient-to-br from-[#0D9488] to-[#14B8A6] text-white flex items-center justify-center shadow-sm">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">
                  Have an account? Join the conversation
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Register or sign in to share posts and reply on the Freedom Wall.
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToAccount}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Go to Account
              </button>
            </div>
          ) : (
            <form onSubmit={handlePublish} className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-teal-50/60 border border-teal-200/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0E7490] to-[#0F766E] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(student.fullName, isAnonymous)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {isAnonymous ? 'Bulan Commuter (Anonymous)' : student.fullName}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">
                      {getAccountSubtitle(student)}
                    </p>
                  </div>
                </div>
                {student.verificationStatus === 'verified' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-teal-800 border border-teal-200 text-[11px] font-semibold shrink-0">
                    <CheckCircle2 className="w-3 h-3 text-teal-700" />
                    Verified
                  </span>
                )}
              </div>

              {feedback && (
                <div
                  role="status"
                  className={`p-3 rounded-xl border text-xs font-medium ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {feedback.message}
                </div>
              )}

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">Topic</span>
                <div className="grid grid-cols-2 gap-2">
                  {COMPOSER_TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopic(t)}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors ${
                        topic === t
                          ? 'bg-[#0F766E] border-[#0F766E] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-teal-50/60'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="wall-content" className="text-xs font-semibold text-slate-700">
                    Share Your Thoughts *
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {content.length}/600
                  </span>
                </div>
                <textarea
                  id="wall-content"
                  rows={4}
                  maxLength={600}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Share commute advice, fare experiences, shoutouts, or anything on your mind..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 rounded"
                />
                <span>Post anonymously (hides your name, shows school/TODA)</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Posting to Wall...' : 'Post to Public Freedom Wall'}
              </button>
            </form>
          )}
        </div>
      </section>

      <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Public Freedom Wall</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Open community feed · {posts.length} public {posts.length === 1 ? 'post' : 'posts'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing}
            className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh Wall
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {TOPICS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopicFilter(t)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                topicFilter === t
                  ? 'bg-[#0F766E] text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {filteredPosts.length === 0 ? (
          <div className="py-12 text-center space-y-2 border-t border-slate-100">
            <MessageSquare className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-700">No thoughts posted in this topic yet</p>
            <p className="text-xs text-slate-500">
              Be the first to share a commute message on the Freedom Wall.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {filteredPosts.map((post) => {
              const isOwnPost = student?.id === post.studentId;
              const draft = replyDrafts[post.id] || '';
              return (
                <article key={post.id} className="py-5 first:pt-4 last:pb-0 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0E7490] to-[#0F766E] text-white flex items-center justify-center text-xs font-bold shrink-0">
                        {getInitials(post.authorName, post.isAnonymous)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900">
                            {post.authorName}
                          </span>
                          {post.authorVerified && (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-teal-700 shrink-0"
                              aria-label="Verified Account"
                            />
                          )}
                          <span className="text-xs font-semibold text-teal-700">
                            · {post.topic}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {post.authorSchool} · {formatRelativeTime(post.createdAt)}
                          {post.pendingSync ? ' · Saving offline' : ''}
                        </p>
                      </div>
                    </div>

                    {isOwnPost && (
                      <button
                        type="button"
                        onClick={() => void handleDeletePostClick(post.id)}
                        aria-label="Delete your post"
                        className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                    {post.content}
                  </p>

                  <div className="pl-3 sm:pl-4 border-l-2 border-teal-200/80 space-y-2.5">
                    {post.replies.length > 0 && (
                      <div className="space-y-2">
                        {post.replies.map((reply) => {
                          const isOwnReply = student?.id === reply.studentId;
                          return (
                            <div
                              key={reply.id}
                              className="p-3 rounded-2xl bg-[#F5FAFA] border border-slate-200/80 space-y-1"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <CornerDownRight className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                                  <span className="text-xs font-bold text-slate-900">
                                    {reply.authorName}
                                  </span>
                                  {reply.authorVerified && (
                                    <CheckCircle2 className="w-3 h-3 text-teal-700 shrink-0" />
                                  )}
                                  <span className="text-[11px] text-slate-500 truncate">
                                    · {reply.authorSchool} · {formatRelativeTime(reply.createdAt)}
                                  </span>
                                </div>
                                {isOwnReply && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteReplyClick(post.id, reply.id)}
                                    aria-label="Delete your reply"
                                    className="p-1 text-slate-400 hover:text-red-700 rounded transition-colors shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pl-5 whitespace-pre-wrap break-words">
                                {reply.content}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {student ? (
                      <form onSubmit={(e) => handleSendReply(e, post.id)} className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={400}
                            value={draft}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            placeholder={`Reply to ${post.authorName}...`}
                            className="flex-1 min-h-[42px] px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                          />
                          <button
                            type="submit"
                            disabled={sendingReplyFor === post.id}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Reply
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(replyAnonymous[post.id])}
                              onChange={(e) =>
                                setReplyAnonymous((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.checked,
                                }))
                              }
                              className="w-3.5 h-3.5 accent-teal-700 rounded"
                            />
                            Reply anonymously
                          </label>
                          {replyErrorFor[post.id] && (
                            <span className="text-[11px] text-red-700 font-medium">
                              {replyErrorFor[post.id]}
                            </span>
                          )}
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={onGoToAccount}
                        className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1 py-1"
                      >
                        Sign in or register an account to reply
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
