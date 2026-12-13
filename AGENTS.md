# Public website publication reviews

## CRM and website interaction design

For CRM interface work, including components with no precedent, read [the CRM design and interaction guide](docs/crm-design.md) before designing or editing. **Registar venda** in `apps/crm/src/routes/(app)/viaturas/[id]/vender/+page.svelte` is the owner's reference for the current direction. The old prototypes in `design-system.md` are historical. The public website has its [own visual identity](docs/site-visual-identity.md).

Start from the user's task. Inspect a working example with a similar interaction and the shared styles. Carry over its hierarchy, restrained graphite surfaces, clear primary action, immediate feedback and continuity of motion. For a new pattern, identify what should stay in place, what should respond and how the user can recover.

When given creative freedom, explore a composition or interaction suited to the task. Keep the CRM identity by default. Honour explicit requests for a different direction within the requested scope. Use the guide's final checks and report what was actually verified. Record lasting design decisions in the guide when the owner adopts them.

The owner prefers smooth transitions that make state changes easy to follow. When a selected item becomes a summary, keep its identity visible as it moves into place. When reopening a list or expanding a section, reveal content in its reading direction and let the surrounding layout adjust smoothly. Tailor motion to the action, keep keyboard focus predictable, and respect reduced-motion preferences.

For each UI change, check the surrounding layout in both directions, including rapid reversals. Keep neighbouring values and actions stable where possible. When a selection changes the amount of visible content, animate the container and the elements it moves together. Check intermediate frames as well as the final layout on desktop and mobile.

## Public image delivery experiment

For requests about the single-photo experiment or restoring responsive images (including “Desfaz a experiência de foto única”), first read `docs/photo-delivery-experiment.md`. It identifies the isolated image commit, durable remote tags and targeted rollback procedure. Preserve later changes, the WebP84 compression recipe, Storage masters and unrelated CRM fixes. This is operational context, not an additional approval policy.

## Open questions for the CRM sale workflow

The owner wants to revisit vehicle VAT in a later planning discussion:

- Vehicle VAT. Review real purchase and sale invoices with the dealership's accountant to determine the applicable VAT regime and how the CRM should record it independently of buyer type.

The owner approved recording deposits and payments on each sale, including amounts due from the finance provider and the remaining balance after the trade-in. Bank statement reconciliation stays outside this workflow.

The owner approved two invoice features for implementation at the end of the discussion:

- Associate an already-issued invoice's official number and PDF with the sale. Searching by the number should find the sale and the vehicle.
- Prepare the sale registration flow for external invoice issuance. Persist a stable issuance request per sale, reuse it across retries and concurrent submissions, and recognise an invoice already linked manually. An uncertain provider response must be reconciled before another issuance attempt. While the provider is unconfigured, expose an accurate local status and allow manual association. Enable actual issuance only once the provider API and its duplicate-prevention guarantees are known.

## Publication readiness

When reviewing publication readiness or answering whether the public website is ready to launch, first read `docs/publication-readiness.md` and `apps/website/src/lib/publicationReadiness.json`. The owner explicitly requested visible placeholders until official information is supplied. Do not treat legal-page existence, passing tests or completed UI work as publication approval. Preserve pending items until confirmed, record the evidence when resolving them, and distinguish legal/data readiness from technical build verification. This is a review checklist, not an additional permission policy.

## Worktree deletion incident safeguards

These rules record the owner's explicit request after two reported deletion incidents. The investigation linked the documented 2026-10-28 source loss to automatic worktree cleanup while a worktree shared the main checkout's node_modules through an NTFS junction. The exact process responsible for each deletion remains unproven. Preserve this incident context for every future deletion or cleanup decision.

- Do not initiate automatic worktree or dependency cleanup. Destructive operations require explicit human authorization for their exact scope; authorization to discard code does not implicitly authorize deleting secrets or local configuration.
- Before any removal, present an inventory of absolute paths, validate every ancestor and reparse point, and resolve link destinations. Protect the primary checkout at C:/Users/Goncalo/Desktop/AI/AutoNunesMartins and every checkout outside the approved target. Stop if traversal can reach them. Never follow a junction or symbolic link outside the approved target during deletion.
- Preserve source, tests, configurations, .env files, ignored and untracked files, and unstaged or staged changes unless their disposal is explicitly authorized. Git ignore status, a clean status, merged commits, or a current remote does not establish that local files are disposable. Arrange appropriate protected preservation before authorized deletion; do not copy secrets to an insecure location.
- Do not use git worktree remove --force, archive operations, or recursive deletion on a checkout with unresolved shared links. Any link isolation/removal needs its own validated procedure that removes only the link and leaves the target untouched. Stop on a Git failure; never compensate with a recursive filesystem deletion.
- Never create node_modules junctions or equivalent dependency-directory links between checkouts. Use independent dependency installations; shared package caches must not expose another checkout's source to cleanup.
- Never reproduce destructive behavior against the real project, production resources, or real credentials. Use a disposable isolated environment without access to important files.
- These instructions constrain agent actions; they do not enforce restrictions on internal Codex Desktop workers. Disabling application automatic cleanup and adding operating-system isolation require their own authorized configuration changes. Do not claim that this file alone prevents another incident.
