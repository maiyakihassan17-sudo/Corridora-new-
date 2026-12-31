import { Check, X } from 'lucide-react';
import type { NotificationDTO } from '../types/mvp';
import { formatDateTimeShort } from '../utils/format';

interface NotificationsDrawerProps {
  open: boolean;
  notifications: NotificationDTO[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
}

export function NotificationsDrawer({
  open,
  notifications,
  onClose,
  onMarkRead,
}: NotificationsDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
    >
      <button
        type="button"
        aria-label="Close notifications backdrop"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside className="w-full max-w-sm bg-[#131B36] border-l border-white/10 h-full flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Notifications</h2>
            <p className="text-xs text-slate-400">
              In-app updates while Corridora is open
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 corridora-scroll">
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-10">
              No updates yet.
            </p>
          ) : (
            notifications.map((item) => {
              const unread = !item.readAt;
              return (
                <article
                  key={item.id}
                  className={`rounded-xl border p-3.5 ${
                    unread
                      ? 'bg-[#1C2541] border-[#00E5FF]/35'
                      : 'bg-[#0B132B]/50 border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {item.title}
                    </h3>
                    {unread && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        className="text-[11px] font-semibold text-[#00E5FF] hover:underline shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Read
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {item.body}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-2 tabular-nums">
                    {formatDateTimeShort(item.createdAt)}
                  </p>
                </article>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
