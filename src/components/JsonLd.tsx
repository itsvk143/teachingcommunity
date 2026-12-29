import React from 'react';

interface JsonLdProps {
  data: Record<string, unknown> | null | undefined;
}

export default function JsonLd({ data }: JsonLdProps) {
  if (!data || typeof data !== 'object') return null;

  // Escape '<' to prevent inline </script> breakout from untrusted profile strings
  const safeJson = JSON.stringify(data).replace(/</g, '\\u003c');

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJson }}
    />
  );
}
