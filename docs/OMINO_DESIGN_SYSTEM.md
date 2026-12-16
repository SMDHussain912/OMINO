# OMINO Design System

## Brand direction
OMINO uses a distinct **Modern Urban** visual language. Do not copy Blinkit, Swiggy, Zepto, or another quick-commerce product's layouts, visual motifs, or brand palette.

## Core palette
- Midnight: `#17152B` — brand depth, headers, high-emphasis surfaces.
- Iris: `#6554D9` — primary actions, selected states, links.
- Iris deep: `#5141C5` — pressed/hover primary actions.
- Lavender: `#EFEDFF` — soft selected and supportive surfaces.
- Coral: `#FF806E` — occasional emphasis, never for every action.
- Canvas: `#F7F6FC` — app background.
- Ink: `#19172B` — primary text.
- Muted: `#706D83` — secondary text.
- Border: `#E8E5F2` — separators and card outlines.
- White: `#FFFFFF` — primary cards and elevated surfaces.

## Shared principles
- One OMINO brand across Client, Rider, Admin, and customer web.
- Consistent typography, spacing scale, corner radii, icon weight, focus states, and motion.
- Keep screens task-focused: customer discovery and checkout; rider dispatch and delivery; admin operations and oversight.
- Use clear hierarchy, accessible contrast, readable touch targets, and responsive layouts.
- Avoid clutter, excessive gradients, noisy badges, and false urgency.
- Respect reduced-motion preferences on web and keep mobile interactions subtle.

## Surface-specific rules
- Client: calm, welcoming, product-first, simple checkout.
- Rider: high-contrast, glanceable, large controls, minimal distractions.
- Admin: structured dashboards, dense information grouped into clear panels, predictable tables and forms.
- Web: responsive customer storefront with a visible Android download entry point.

## Implementation note
The token layer is the source of truth. Existing legacy utility classes are temporarily mapped to OMINO tokens while individual screens are migrated. New UI must use the palette above rather than legacy green/yellow values.
