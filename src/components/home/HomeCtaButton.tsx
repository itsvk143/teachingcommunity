"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";

export default function HomeCtaButton() {
  const { data: session } = useSession();

  return (
    <Link href={session ? "/dashboard" : "/register"}>
      <Button className="h-14 px-10 bg-white text-gray-900 hover:bg-gray-100 font-bold text-lg rounded-full">
        {session ? "Go to Dashboard" : "Sign Up Now"}
      </Button>
    </Link>
  );
}
