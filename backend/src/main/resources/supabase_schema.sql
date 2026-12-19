-- YearLens Supabase PostgreSQL schema
-- Run once in the Supabase SQL Editor (https://supabase.com/dashboard)

CREATE TABLE IF NOT EXISTS public.year_reviews (
    review_id TEXT PRIMARY KEY,
    owner_uid TEXT,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (backend uses server-side secret key; no anon access exposed)
ALTER TABLE public.year_reviews ENABLE ROW LEVEL SECURITY;

-- Restrict direct public/anon access to year_reviews
REVOKE ALL ON TABLE public.year_reviews FROM anon;
REVOKE ALL ON TABLE public.year_reviews FROM authenticated;
