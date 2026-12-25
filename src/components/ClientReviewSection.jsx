'use client';

import React, { useState, useEffect } from 'react';
import ReviewSection from './ReviewSection';

export default function ClientReviewSection(props) {
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
    }, []);

    if (!isMounted) {
        return (
            <div role="status" aria-label="Loading reviews" className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 animate-pulse">
                <div className="h-7 w-40 bg-gray-200 rounded mb-6"></div>
                <div className="h-20 bg-gray-100 rounded-lg mb-6"></div>
                <div className="h-32 bg-gray-100 rounded-xl"></div>
            </div>
        );
    }

    return <ReviewSection {...props} />;
}
