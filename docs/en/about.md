# About project

## Purpose

Nornis is a web service for creating fictional universes for games, books and other creative works. The service gives authors a single workspace to define a world and its characters, then develop coherent plots with an AI screenwriter.

## Audience and context

The service is intended for authors, screenwriters, game designers and worldbuilders working individually or in teams. The author describes a world (genre, rules, lore), creates characters (personality, facts, features) and uses AI to build a plot.

## Goals and success criteria

- Provide a single workspace for world rules, lore, characters and stories.
- Generate plots that respect world rules and character traits.
- Make AI act as a creative partner that finds contradictions and offers alternatives.

The MVP success criterion: a user can sign up, create a world and characters, and generate and review a plot with the AI screenwriter.

## Key capabilities (MVP)

- Public landing page with a project description (SSR/SSG) and the application itself.
- Authentication with access and refresh tokens.
- Public and private worlds; private worlds support team work via invite links.
- World rules and lore, characters, and AI-assisted plot generation.
- Russian and English interface.
- AI provider: ProxyAPI with configurable model selection.

## AI screenwriter

AI MUST act as a screenwriter and creative partner, not a plain text generator. System prompts configure these competencies:

1. Dramaturgy — story structure, conflict, tension, climax and resolution.
2. Characters — personality, motivation, psychology, relationships and development.
3. Worldbuilding — lore, history, culture, world laws and their effect on events.
4. Narrative — intrigue, plot twists, atmosphere, symbolism and information reveal.
5. Causal reasoning — every event has a reasoned cause and consequence.
6. Creativity — original ideas, unexpected solutions and plot moves.
7. Critical thinking — finding plot holes and contradictions, reasoned critique and alternative proposals.

## Out of scope for MVP

- Email delivery and email invitations; invite links are used instead.
- Usage limits and billing.
- Interface languages other than Russian and English.
- Production deployment and production infrastructure beyond local Docker development.

## Constraints

- The application runs in Docker using Docker Compose.
- Data is stored in PostgreSQL; files use S3-compatible storage.
- AI orchestration and system prompts live in the backend; the frontend only calls the API.
- The AI model MUST be configurable to test different models through ProxyAPI.

## Product decisions

- AI screenwriter competencies are a core product requirement. Reason: plot quality and logic distinguish the service. Consequence: prompts and the generation pipeline require dedicated design and testing.
- Worlds can be public or private; private worlds are shared via invite links. Reason: support both public and team scenarios. Consequence: invite link handling and access checks are required; email sending is deferred.
- All components run in Docker. Reason: a reproducible environment. Consequence: development and checks go through Docker Compose.
