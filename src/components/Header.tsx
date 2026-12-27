"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Button } from "./ui/button";
import MobileNav from "./MobileNav";
import { LogOut, LayoutDashboard, Shield, ChevronDown, Mail, BookOpen, MessageSquare } from "lucide-react";

const Header = () => {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const userRole = (session?.user as { role?: string } | undefined)?.role;
  const canAccessDiscussion = Boolean(session?.user && userRole && userRole !== "user");

  useEffect(() => {
    if (session?.user?.email) {
      fetch("/api/messages/unread")
        .then((res) => res.json())
        .then((data) => setUnreadCount(data.unread || 0))
        .catch((err) => console.error(err));
    }
  }, [session]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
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

          <MobileNav unreadCount={unreadCount} />
        </div>
      </div>
    </header>
  );
};

export default Header;
