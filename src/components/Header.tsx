"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Button } from "./ui/button";
import MobileNav from "./MobileNav";
import { LogOut, LayoutDashboard, Shield, ChevronDown, Mail, BookOpen, MessageSquare, Bell, CheckCheck } from "lucide-react";

interface NotificationItem {
  _id: string;
  title: string;
  body?: string;
  href?: string;
  isRead?: boolean;
  createdAt?: string;
}

const Header = () => {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifsLoading, setNotifsLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const canAccessDiscussion = Boolean(session?.user && userRole && userRole !== "user");

  useEffect(() => {
    if (session?.user?.email) {
      fetch("/api/messages/unread")
        .then((res) => res.json())
        .then((data) => setUnreadCount(data.unread || 0))
        .catch((err) => console.error(err));

      fetch("/api/notifications?countOnly=1")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (typeof data?.unreadCount === "number") {
            setNotificationUnreadCount(data.unreadCount);
          }
        })
        .catch(() => {});
    }
  }, [session]);

  const toggleNotifications = async () => {
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (!nextOpen) return;

    setNotifsLoading(true);
    try {
      const res = await fetch("/api/notifications?limit=10");
      if (res.ok) {
        const data = await res.json();
        setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
        if (typeof data?.unreadCount === "number") {
          setNotificationUnreadCount(data.unreadCount);
        }
      }
    } catch {
      // keep existing notifications list cleanly
    } finally {
      setNotifsLoading(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        setNotificationUnreadCount(0);
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } catch {
      // ignore transient error
    }
  };

  const handleMarkOneRead = async (id: string) => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.unreadCount === "number") {
          setNotificationUnreadCount(data.unreadCount);
        }
        setNotifications((prev) =>
          prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
        );
      }
    } catch {
      // ignore transient error
    } finally {
      setNotifOpen(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <header className="py-4 bg-white/90 backdrop-blur-md sticky top-0 z-50 border-b border-gray-200 shadow-sm">
      <div className="container mx-auto flex justify-between items-center px-4 md:px-6">
        {/* LOGO SECTION */}
        <Link href="/" className="flex items-center gap-2 group" aria-label="Teaching Community Home">
          <div className="relative w-10 h-10 mr-2">
            <Image src="/logo.png" alt="Teaching Community Logo" fill sizes="40px" className="object-contain" />
          </div>
          <span className="text-xl xl:text-2xl font-bold text-gray-800 tracking-tight">
            Teaching<span className="text-blue-600">Community</span>
          </span>
        </Link>

        {/* PRIMARY NAVIGATION LINKS (Desktop) */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-6">
          <Link
            href="/library"
            className={`inline-flex items-center gap-1.5 text-sm font-semibold transition-colors ${
              pathname === "/library" ? "text-blue-600" : "text-gray-600 hover:text-blue-600"
            }`}
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" /> Library
          </Link>
          {canAccessDiscussion && (
            <Link
              href="/discussion"
              className={`inline-flex items-center gap-1.5 text-sm font-semibold transition-colors ${
                pathname?.startsWith("/discussion") ? "text-blue-600" : "text-gray-600 hover:text-blue-600"
              }`}
            >
              <MessageSquare className="w-4 h-4" aria-hidden="true" /> Discussion
            </Link>
          )}
        </nav>

        {/* RIGHT SIDE: User Actions & Hamburger */}
        <div className="flex items-center gap-4 xl:gap-6">
          {/* USER ACTIONS (Desktop) */}
          <div className="hidden sm:flex items-center gap-4">
            {status === "loading" ? (
            <div className="flex items-center gap-3 min-w-[148px] justify-end" aria-hidden="true">
              <div className="h-9 w-16 rounded-md bg-gray-100 animate-pulse" />
              <div className="h-9 w-20 rounded-md bg-gray-100 animate-pulse" />
            </div>
          ) : session ? (
              <>
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={toggleNotifications}
                    aria-expanded={notifOpen}
                    aria-haspopup="menu"
                    aria-label={
                      notificationUnreadCount > 0
                        ? `Notifications (${notificationUnreadCount} unread)`
                        : "Notifications"
                    }
                    title="Notifications"
                    className="relative p-2 text-gray-500 hover:text-blue-600 transition hover:bg-gray-50 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <Bell className="w-5 h-5" aria-hidden="true" />
                    {notificationUnreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full border-2 border-white flex items-center justify-center">
                        {notificationUnreadCount > 9 ? "9+" : notificationUnreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div
                      role="region"
                      aria-label="Notifications feed"
                      className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden z-50"
                    >
                      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                        <span className="text-sm font-bold text-gray-900">Notifications</span>
                        {notificationUnreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                          >
                            <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" /> Mark all read
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
                        {notifsLoading ? (
                          <div className="p-4 text-xs text-gray-500 text-center">Loading alerts...</div>
                        ) : notifications.length === 0 ? (
                          <div className="p-6 text-xs text-gray-500 text-center">No recent notifications.</div>
                        ) : (
                          notifications.map((notif) => (
                            <Link
                              key={notif._id}
                              href={notif.href || "/dashboard"}
                              onClick={() => handleMarkOneRead(notif._id)}
                              className={`block px-4 py-3 hover:bg-gray-50 transition ${
                                notif.isRead ? "bg-white" : "bg-blue-50/40"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-gray-900">{notif.title}</p>
                                {!notif.isRead && (
                                  <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />
                                )}
                              </div>
                              {notif.body && (
                                <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{notif.body}</p>
                              )}
                            </Link>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <Link
                  href="/inbox"
                  aria-label={unreadCount > 0 ? `Inbox (${unreadCount} unread)` : "Inbox"}
                  className="relative p-2 text-gray-500 hover:text-blue-600 transition hover:bg-gray-50 rounded-full"
                  title="Inbox"
                >
                  <Mail className="w-5 h-5" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white"></span>
                  )}
                </Link>

                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    aria-expanded={dropdownOpen}
                    aria-haspopup="menu"
                    aria-label="Account menu"
                    className="flex items-center gap-2 px-3 py-2 rounded-full border border-gray-200 hover:bg-gray-50 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-sm">
                      {session.user?.name?.[0]?.toUpperCase() || "U"}
                    </div>
                    <span className="text-sm font-medium text-gray-700 max-w-[100px] truncate hidden md:inline">
                      {session.user?.name}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`w-4 h-4 text-gray-500 transition-transform ${dropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {dropdownOpen && (
                    <div
                      role="menu"
                      aria-label="User options"
                      className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-gray-100 py-1 overflow-hidden animate-in fade-in zoom-in-95 duration-200 origin-top-right"
                    >
                      <div className="px-4 py-3 border-b border-gray-100">
                        <p className="text-sm font-semibold text-gray-900 truncate">{session.user?.name}</p>
                        <p className="text-xs text-gray-500 truncate">{session.user?.email}</p>
                      </div>

                      <div className="py-1">
                        {(session.user as { role?: string })?.role === "admin" && (
                          <Link
                            href="/admin"
                            role="menuitem"
                            onClick={() => setDropdownOpen(false)}
                            className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <Shield className="w-4 h-4" aria-hidden="true" /> Admin Panel
                          </Link>
                        )}
                        <Link
                          href="/dashboard"
                          role="menuitem"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <LayoutDashboard className="w-4 h-4" aria-hidden="true" /> Dashboard
                        </Link>
                      </div>

                      <div className="border-t border-gray-100 py-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => signOut({ callbackUrl: "/" })}
                          className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 text-left"
                        >
                          <LogOut className="w-4 h-4" aria-hidden="true" /> Sign Out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" className="font-semibold text-gray-600 hover:text-blue-600">
                    Log In
                  </Button>
                </Link>
                <Link href="/register">
                  <Button className="bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-md rounded-full px-6">
                    Sign Up
                  </Button>
                </Link>
              </>
            )}
          </div>

          <MobileNav unreadCount={unreadCount} notificationUnreadCount={notificationUnreadCount} />
        </div>
      </div>
    </header>
  );
};

export default Header;
