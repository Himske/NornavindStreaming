# Nornavind Streaming

Nornavind Streaming is a movie and TV discovery application with accounts,
watchlists, subscriptions, and a demo player. It uses The Movie Database (TMDB)
for movie, TV, and people information.

## Features

- Browse and search movies, TV shows, and people, including cast, seasons, and
  filmographies.
- Register and sign in, save titles to a watchlist, and resume demo playback.
- Compare subscription plans, simulate checkout and renewals, and schedule
  plan changes.
- Manage users and subscription plans through administrator pages.

**This is a demo, not a production streaming service.** Payments and email
confirmation are simulated. The player shows a trailer or sample video, not
the actual movie or show, and does not enforce subscription video quality.

## Technology

- **Frontend:** React, Vite, React Router, and Material UI.
- **Backend:** FastAPI, SQLAlchemy, SQLite, and Alembic.
- **Content:** TMDB API; trailers and sample video are hosted by third parties.

## Getting started

Start with the [backend setup guide](backend/README.md#getting-started) to
configure the environment, apply migrations, and run the API. Then follow the
[frontend setup guide](frontend/README.md#getting-started) to install
dependencies and start the web application. A TMDB API Read Access Token is
required to load content.

The backend and frontend guides also contain testing commands, configuration
details, and information about the current development-only flows.

## Future development

- Add caching.
- Implement a real email confirmation flow.
- Add email and password change flows.
- Integrate a real payment gateway or payment solution.
- Track watch history for individual TV show episodes.
- Implement a real player that restricts video quality based on the
  subscription.

This product uses the TMDB API but is not endorsed or certified by TMDB.