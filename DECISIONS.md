# Deduplication

The form, inbound API and CSV rows share the same intake function. After trimming the message and normalizing line endings, we derive its database UUID from SHA-256. Case, punctuation and interior spaces are significant. Source and external ID are excluded because one inquiry can arrive through multiple channels. Matching on email alone would suppress distinct inquiries.

The first successful insert keeps its source, review state and delivery history. Replays return HTTP 200 with the existing lead ID and duplicate=true. The primary key resolves simultaneous inserts so only the winner can initiate automatic delivery. Overlapping requests may both perform extraction. Historical random-ID rows remain intact and do not participate in the new matching scheme.
