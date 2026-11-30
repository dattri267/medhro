# Medhro: pitch deck text (paste into slides; keep as real text, not images)

## 1. Problem and solution
Kirana owners run sales, customer udhaar, supplier payments, stock and expiry from memory and paper registers. Entries get missed, so payments are forgotten, shelves run empty and stock expires. Software exists but takes typing and time they do not have.
Medhro lets the owner say what happened in Hindi or English. It understands, asks him to confirm, updates udhaar, stock and supplier bills, and then tells him what needs attention. Its key feature is the cash-gap warning: it connects what he owes suppliers with what customers owe him, e.g. "Possible ₹4,333 cash shortfall by Tuesday; collecting from Irfan and Ramesh will cover the shortfall."

## 2. Who it is for
Owners of kirana and neighbourhood shops who manage on paper and memory. [FILL IN: number of kirana stores in India with a cited source and year. Do not use a figure you cannot source.] Start with shops that already give udhaar and buy from 3 to 5 distributors.

## 3. What it depends on
- Browser speech recognition (`hi-IN` / `en-IN`): free, but works reliably only in Chrome/Android. If unavailable: typing and tappable lines still run the same logic.
- Cloud speech-to-text (Sarvam saaras:v4), optional: supports Hindi (`hi-IN`) and English (`en-IN`); costs per audio minute [FILL IN: current price from Sarvam, and your cost per shop per month]. If it gets costly or stops: the app falls back to browser voice, then typing. Nothing else breaks.
- Rule-based parser: no per-use cost and no outside service. Limit: it covers known shop vocabulary. Next step: add an LLM parser behind the same confirmation step.
- Hosting: one small container. If it stops, the Docker image runs anywhere.
- Safety: nothing is saved without the owner's confirmation, and every save can be undone.

## 4. Launch plan
- Weeks 1-2: pilot with 5 shops near us. Sit with each owner for 20 minutes, watch what confuses them, fix the confirmation wording.
- Weeks 3-6: grow through distributors' salesmen (they visit every shop weekly) and local trader WhatsApp groups.
- Learn: how many entries per day an owner voice-enters, and whether the Needs Attention list changes what he does (collects udhaar, reorders on time).
- [FILL IN with real pilot results and one quote from a shopkeeper if you get it.]
