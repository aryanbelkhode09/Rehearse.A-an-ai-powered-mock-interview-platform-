"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Award,
  Bell,
  BookOpen,
  CheckCheck,
  FileBarChart2,
  Flame,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { NotificationItem, NotificationsListResponse } from "@/types/api";

function getCategoryMeta(category: string) {
  switch (category) {
    case "streak":
      return { icon: Flame, bg: "bg-amber-100 text-amber-600" };
    case "module":
      return { icon: BookOpen, bg: "bg-indigo-100 text-indigo-600" };
    case "badge":
      return { icon: Award, bg: "bg-emerald-100 text-emerald-600" };
    case "report":
      return { icon: FileBarChart2, bg: "bg-cyan-100 text-cyan-600" };
    default:
      return { icon: Bell, bg: "bg-violet-100 text-violet-600" };
  }
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiRequest<NotificationsListResponse>("/notifications");
      setUnreadCount(data.unread_count);
      setItems(data.items);
    } catch {
      // ignore silently if unauthenticated during transition
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const markRead = async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: "PATCH" });
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest("/notifications/read-all", { method: "POST" });
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) loadNotifications();
        }}
        aria-label="Open notifications"
        className="spring-press relative flex h-9 w-9 items-center justify-center rounded-full border border-white/75 bg-white/70 text-slate-600 shadow-sm backdrop-blur-md hover:bg-white hover:text-slate-900"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="liquid-glass-strong liquid-pop absolute right-0 z-50 mt-2.5 w-80 overflow-hidden rounded-[22px] sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
              <p className="text-xs text-slate-500">
                {unreadCount} unread reminder{unreadCount === 1 ? "" : "s"}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                You&apos;re all caught up!
              </div>
            ) : (
              items.map((item) => {
                const meta = getCategoryMeta(item.category);
                const Icon = meta.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (!item.is_read) markRead(item.id);
                    }}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50",
                      !item.is_read && "bg-indigo-50/40"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                        meta.bg
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {item.title}
                        </p>
                        {!item.is_read && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {item.body}
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-slate-400">
                        {formatRelativeTime(item.created_at)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
