# Product Summary - Minerva Atlas

## Summary
Minerva Atlas is a knowledge-sharing platform for Minerva University students.

It helps current and incoming students discover practical, Minerva-specific information about rotation cities by bringing together:

- student experiences and recommendations;
- structured information about places and cities.

## Problem
Minerva University students rotate around the world each semester. Thus, students need information and insights when moving to new rotation cities and navigating their new lives for 4 months to a year. 

Currently, knowledge are scattered across many platforms.
- Official information in my.minerva.edu, Student Handbook, etc.
- Student-generated knowledge (insights, tips), which can be difficult to retain because it's buried in messages or disappear between cohorts.

Target users: current and incoming Minerva students, and alumni

# Scope

## In scope
- Email and password sign-up and sign-in through Better Auth, limited to `minerva.edu` and `uni.minerva.edu` addresses and enforced on the server. Student content requires sign-in. Signed-out visits to the homepage show a public introduction with links to sign up and log in. Protected links still open sign-in and preserve the destination.
- City selection, including a **General** option for insights with no city.
- Browsing, keyword search, and category filtering.
- Creating, editing, and deleting your own insights.
- Upvoting insights. There are no downvotes.
- Optional Google Maps place tagging is available when creating an insight with a configured Maps key. Browse, My insights, and insight details show a carousel of tagged places in selection order. In the lists, each card loads its details as it comes into view. Cards link to Google Maps and show the neighborhood or short address. Failed lookups show “Place unavailable”.
- **Agent** and **Discover** nav items that link to empty placeholders until those features are built.

## Later iterations
- Google sign-in
- 2-step verification for `uni.minerva.edu` accounts that use email and password
- Password reset
- Media uploads
- Comments
- Interactive map and custom map pins
- Official vs. student content labels
- AI features

# Core user flows

1. Sign up with a name, university email, and password, or sign in with an email and password.
   - After sign-up, enter an optional class and select a rotation city before opening the app. The welcome screen greets the student by name and shows the city's local time. **Start exploring** opens the link the student originally followed or Browse in their rotation city. Accounts created before onboarding existed skip it.
2. Browse by city or General, search or filter by category, and open an insight.
3. Contribute: create an insight with body text and one or more categories
   - The currently selected city is prefilled and can be changed to several cities or none.
   - Title and source URL are optional. Use **Tag places** to search for up to 10 places and remove any tag before posting.
   - Authors can edit their own insights and permanently delete them.
4. Interact: open an insight -> upvote it, or remove the upvote
5. Share or manage: open the insight's three-dot menu from a feed row, insight details, or My insights
   - Everyone signed in sees **Copy link**.
   - The logged-in author sees **Copy link**, **Edit**, and **Delete**, in that order.
   - Copy link copies a shareable URL that opens that insight's detail dialog. Recipients still need to sign in; sharing does not make content public.
   - Edit opens the shared form with existing values. Delete opens permanent-delete confirmation before removing the insight.

6. Manage your profile: open **My profile** from the account menu to edit your display name, optional class (cohort), and current rotation city. University email is read-only. The rotation city is private. Browse uses the city in the link first, then the last city remembered on this device, then the rotation city, and finally San Francisco.
   - **My insights** appears below the profile form, showing your contributions across all cities and General, newest first, with numbered pagination.

# Browsing and ownership rules
- An insight appears in the feed of every city it belongs to.
- When browsing without a search, insights with no city appear under General.
- An insight appears under every category it belongs to.
- Searching a specific city includes that city's insights plus insights with no city. Searching General includes only insights with no city.
- Deleting is a hard delete.
- Authors manage only their own insights. There is no admin role or UI; removal requests are handled directly in the database.

See [schema.md](schema.md) for the data schema.
