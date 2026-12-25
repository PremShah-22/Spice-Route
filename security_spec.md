# Security Spec — Spice Route Personal Food Passport

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`savedRecipes`, `stamps`, `shoppingList`) belongs strictly to the authenticated user matching `userId == request.auth.uid`.
2. Users must have verified identity (`request.auth != null`) and may never read, list, create, update, or delete another user's passport, saved recipes, stamps, or shopping list.
3. No shadow fields or oversized strings/arrays are accepted; every string and array field is explicitly bounded and type-checked.
4. `ownerId`, `createdAt`, `stampedAt`, and `regionId` are immutable after creation.
5. All timestamps on `create` and `update` must equal `request.time`.

## Dirty Dozen Attack Scenarios (All Denied)
1. Unauthenticated read of `/users/alice`.
2. Cross-user read of `/users/alice/savedRecipes/biryani` by `bob`.
3. Cross-user write creating `/users/alice/stamps/tokyo` with `ownerId: "bob"`.
4. Spoofed `ownerId` inside `/users/bob/savedRecipes/ramen` set to `"alice"`.
5. Shadow field injection (`isAdmin: true`) during profile creation.
6. Unbounded `pantryItems` list (> 40 entries) causing storage abuse.
7. Oversized document ID (`> 128` chars or special characters).
8. Forged client `createdAt` timestamp not matching `request.time`.
9. Updating immutable `ownerId` or `createdAt` on an existing saved recipe.
10. Unauthenticated `list` query against `/users/alice/shoppingList`.
11. Value poisoning setting `checked: "yes"` (non-boolean) on a shopping list item.
12. Deleting a passport stamp owned by another user.
