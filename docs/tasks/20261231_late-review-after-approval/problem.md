# Late review after approval — problem

**Headline:** a third reviewer's late concerns are silently ignored once a manuscript is approved, and a manuscript with one review and one silent reviewer can never be decided.

## 1. Late concerns are lost
- 2 of 3 accepts approve a manuscript at once (stakeholder decision 2026-10-11).
- If the third reviewer then submits a critical review, the site saves it but the manuscript stays approved, and nobody is asked to look (`syncJournalReviewStatus` returns early outside review stages).
- The third reviewer can't even send change suggestions: `request-change` refuses approved manuscripts.
- The copy desk can publish it anyway.

## 2. A silent reviewer blocks the decision
- An editor may approve only with 2 completed reviews (owners' meeting).
- With 1 review in and the other reviewer past their deadline, nothing can happen except assigning someone new.
