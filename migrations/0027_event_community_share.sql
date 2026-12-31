-- Hosts can opt a private event into ModeratorAkaBot community announces
-- without listing it on /discover. Public events are already shareable.

ALTER TABLE events ADD COLUMN community_share INTEGER NOT NULL DEFAULT 0;
