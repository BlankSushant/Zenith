# AI Time Management Coach — Project Master Plan

**Project type:** College Mini Project  
**Current scope:** Web-based MVP  
**Primary frontend:** React  
**Backend direction:** Node.js + Express  
**Database:** MongoDB
**AI:** Google Gemini API  
**Authentication:** Not required in MVP  
**Mobile / Voice / Push notifications:** Future scope

---

# 1. Project Vision

The **AI Time Management Coach** is a productivity and time-management web application that combines normal productivity tools with a context-aware AI coach.

The application should allow a user to manually manage:

- Tasks
- Deadlines
- Events
- Habits
- Reminders
- Daily schedules
- Productivity history

The integrated Gemini-powered AI should act as an optional assistant rather than replacing the normal productivity system.

The AI should be able to:

- Help plan a day
- Find available/free time
- Suggest suitable times for events
- Reschedule tasks
- Help recover from missed sessions
- Break large goals/tasks into smaller pieces
- Analyze productivity patterns
- Give personal productivity advice
- Answer context-aware questions about the user's schedule and behavior
- Suggest actions without automatically changing data
- Ask for confirmation before modifying the user's schedule

The core philosophy is:

> **The application manages facts; AI helps with decisions and coaching.**

---

# 2. Core Product Idea

The project should feel like:

> **A personal productivity system with an intelligent coach built into it.**

It should NOT feel like:

> "A normal to-do app with a ChatGPT textbox."

The AI should have clearly defined responsibilities and should interact with the application's actual productivity data when relevant.

---

# 3. Current MVP Scope

## 3.1 Task Management

Users can:

- Create tasks
- Edit tasks
- Delete tasks
- Mark tasks as completed
- Set priority
- Set optional deadline
- Set estimated duration
- View pending, completed, overdue, and missed work

Example:

```text
Finish DBMS Assignment
Priority: High
Deadline: 22 Aug
Estimated duration: 120 minutes
Status: Pending
```

Important distinction:

- **Overdue:** a task's deadline has passed.
- **Missed:** a scheduled work session was not completed.

These concepts should not automatically be treated as the same thing.

---

## 3.2 Habit Management

Users can create recurring habits such as:

- Exercise every day
- Japanese Monday-Friday
- DSA practice Monday-Saturday
- Reading every Sunday

Habit data should support:

- Frequency
- Target duration
- Start date
- Optional end date
- Completion history
- Current streak
- Longest streak
- Completion rate

Streaks should be calculated by the application/database logic rather than by Gemini.

---

## 3.3 Event Management

Events represent things that occupy a specific period of time.

Examples:

- College
- Meeting
- Hangout
- Movie
- Travel
- Appointment

Events are NOT the same as tasks.

Example:

```text
Hangout with Friends
Saturday
7 PM - 10 PM
```

An event does not need a deadline.

It has a start and end time.

---

## 3.4 Reminders

Reminders represent something the user wants the application to remember at a particular time.

Example:

> "Remind me to call Mom tomorrow at 6 PM."

A reminder does not necessarily need:

- a task deadline
- a schedule block
- a duration

For MVP, reminders can be shown within the web application.

Actual mobile push notifications are future scope.

---

## 3.5 Schedule and Time Management

The system should know which parts of the user's time are occupied and which parts are free.

The scheduling system should be able to detect:

- Busy periods
- Free periods
- Scheduling conflicts
- Available time
- Over-scheduling
- Scheduled task sessions
- Scheduled habit sessions
- Events occupying time

Example:

```text
6:00 - 7:00 PM    DSA
7:00 - 8:00 PM    Dinner
8:00 - 9:00 PM    Free
9:00 - 10:00 PM   Exercise
```

The user should be able to manually modify schedules.

The AI can additionally suggest better arrangements.

---

## 3.6 Productivity Tracking and Analytics

The system should maintain actual productivity data instead of relying on AI to infer everything.

Possible metrics:

- Completion rate
- Number of completed tasks
- Number of missed tasks
- Number of postponed tasks
- Planned time
- Actual completed time
- Average session duration
- Habit completion rate
- Current streak
- Longest streak
- Weekly productivity
- Daily productivity trends

Example:

```text
Planned sessions: 28
Completed: 17
Missed: 11
Average planned session: 105 minutes
Average completed session: 62 minutes
```

This historical data becomes useful context for the AI coach.

---

# 4. AI Coach

The AI coach is the main differentiating feature.

The AI should have multiple capabilities rather than one generic chat function.

## 4.1 AI Planner

Purpose:

> "What should I do?"

Example:

User:
> "I have four hours tonight and I need to study DSA, finish DBMS, and exercise."

AI considers:

- Available time
- Task deadlines
- Priorities
- Estimated task durations
- Existing events
- Existing scheduled work
- User preferences when available

Then it proposes a plan.

---

## 4.2 AI Availability Assistant

Purpose:

> "When am I free?"

Example:

User:
> "When am I free this Saturday? I want to go out."

The backend first determines actual free slots.

AI then explains the available options naturally:

```text
You're free Saturday from:
7 PM - 10 PM
```

It may recommend a suitable slot.

The AI should not automatically create the event.

It should ask:

> "Would you like me to add the hangout to your schedule?"

Possible choices:

- Add to schedule
- Choose another time
- Modify manually
- Don't add

---

## 4.3 AI Rescheduling

Example:

User:
> "I have to go out Saturday at 7. Move whatever is there."

The system:

1. Finds conflicts.
2. Identifies affected schedule items.
3. Finds alternative free slots.
4. AI recommends the best alternative.
5. User confirms.
6. Backend applies the change.

Example:

> "You have DSA from 6–8 PM. I can move it to Sunday at 10 AM when you're free. Should I do that?"

---

## 4.4 AI Coaching / Personal Advice

This is a first-class feature, not merely extra chat.

The user can ask personal productivity questions such as:

- "Why do I keep procrastinating?"
- "Why can't I stay consistent?"
- "I keep planning too much and then failing."
- "How can I build a better routine?"
- "I feel overwhelmed by everything I have to do."
- "How can I study for longer without burning out?"

The AI should respond conversationally and practically.

It does NOT need to create a task.

For relevant questions, the backend should provide useful productivity history.

Example:

```text
Last 14 days:
Planned sessions: 28
Completed: 17
Missed: 11
Average planned session: 105 min
Average completed session: 62 min
Most frequently missed category: DSA
Most postponed type: Long study sessions
```

AI can then give personalized advice such as:

> "You've been consistently planning sessions longer than the sessions you actually complete. Consider using 60–75 minute study blocks instead of 2-hour blocks."

The application provides the factual context; Gemini provides interpretation and advice.

---

## 4.5 AI Productivity Analyst

Purpose:

> "What does my data say about my productivity?"

Examples:

- "How productive was I this week?"
- "What am I doing badly?"
- "What time am I most productive?"
- "Which types of tasks do I keep postponing?"

The application calculates objective statistics.

Gemini interprets them and explains patterns in natural language.

---

## 4.6 AI Task Decomposition

Example:

User:
> "I need to learn React."

AI can break the goal into manageable units:

```text
Learn React
- Components
- Props
- State
- Hooks
- Forms
- API integration
```

These may later be converted into tasks if the user explicitly requests it.

---

# 5. Important AI Design Principle

The LLM should NOT be treated as the source of truth.

The architecture should follow:

> **LLM proposes. Application validates. Database persists.**

Examples:

### Availability

Backend calculates whether the user is free.

Gemini does not decide whether a period is actually free.

### Streaks

Backend calculates streaks.

Gemini does not calculate them.

### Task completion

Backend stores completion.

Gemini can comment on completion patterns.

### Schedule changes

Gemini may propose a change.

Backend validates conflicts.

Only after confirmation should the database be modified.

---

# 6. AI Context Strategy

The AI should be **context-aware**, but it should NOT receive the entire database on every message.

The backend should select relevant context based on the user's request.

## Example: Availability question

User:

> "When am I free Saturday?"

Relevant context:

- Saturday events
- Saturday scheduled tasks
- Saturday scheduled habits
- Any other time-occupying items

Unnecessary context:

- Old coaching conversations
- Last month's productivity
- Unrelated reminders

---

## Example: Procrastination question

User:

> "Why do I keep procrastinating?"

Relevant context:

- Recent task completion
- Missed sessions
- Postponements
- Average session duration
- Recent schedule patterns
- Possibly recent coaching conversation

---

## Example: General question

User:

> "What is MongoDB

Potentially no productivity context is required.

This keeps the AI more efficient and relevant.

---

# 7. Conversation Memory

Conversation memory is different from frontend state management such as Redux Toolkit.

It refers to:

> What the AI remembers from previous conversations.

For MVP, conversation history should be stored.

Suggested concept:

```text
Conversation
- id
- created_at
- updated_at
```

```text
Message
- id
- conversation_id
- role
- content
- created_at
```

Roles can include:

- USER
- ASSISTANT

The backend can retrieve recent relevant messages when useful.

The application state and productivity database remain the primary source of truth.

General-purpose long-term AI memory should NOT be implemented in the first MVP because it increases complexity and scope.

---

# 8. AI Response Types

Gemini should not be forced to return only natural language.

The backend can support structured response categories.

Example:

```json
{
  "type": "coaching",
  "message": "You may be overestimating how long you can sustain a session.",
  "actions": []
}
```

Availability example:

```json
{
  "type": "availability",
  "message": "You're free Saturday from 7 PM to 10 PM.",
  "actions": []
}
```

Action proposal example:

```json
{
  "type": "action_proposal",
  "message": "Saturday 7–9 PM is available. I can add your hangout there.",
  "actions": [
    {
      "action": "CREATE_EVENT",
      "requiresConfirmation": true,
      "data": {
        "title": "Hangout",
        "startTime": "2026-08-22T19:00:00",
        "endTime": "2026-08-22T21:00:00"
      }
    }
  ]
}
```

This allows the same AI chat interface to handle:

- Advice
- Information
- Planning
- Availability
- Action proposals

---

# 9. User-Controlled AI Actions

Conversation should NOT automatically modify the database.

Conceptual flow:

```text
User request
    ↓
AI understands intent
    ↓
AI proposes action
    ↓
User confirms
    ↓
Backend validates
    ↓
Database changes
```

Example:

```text
User:
"Add a hangout Saturday evening."

AI:
"You're free 7–10 PM. Add it there?"

User:
"Yes."

Backend:
Create event
Update schedule
```

If the user says no, no data is changed.

---

# 10. Suggested Database Domains

The MongoDB design should be derived from the product behavior.

Initial tables/domains:

```text
tasks
events
habits
habit_completions
schedule_items
task_activities
reminders
conversations
messages
```

A user entity can be introduced later if authentication is added, but authentication is intentionally outside the MVP.

---

# 11. Why MongoDB

MongoDB is the preferred database because the project contains strong relationships and analytical queries and it can also use those things.

Examples of relationships:

```text
Task
  ↓
Task activity

Habit
  ↓
Habit completion

Conversation
  ↓
Messages

Schedule item
  ↓
Task/Event/Habit relationship
```

The project also needs queries such as:

- Which tasks were missed this week?
- What is the completion rate?
- How much time was planned?
- How much time was actually completed?
- Which habits have the longest streak?
- Which tasks are frequently postponed?
- What time periods are free?

These are well suited to relational data and SQL aggregation.

MongoDB would still be technically possible, relational data is the recommended choice for this project.

---

# 12. Scheduling Engine

The scheduling engine should be a deterministic backend component.

Responsibilities:

- Detect occupied time
- Calculate free time
- Check conflicts
- Validate schedule proposals
- Detect over-scheduling
- Manage scheduled task sessions
- Manage habit sessions
- Respect events

Example:

```text
7–8 PM   DSA
8–9 PM   Dinner
9–10 PM  Free
```

The scheduling engine determines the truth:

```text
7–9 PM is not fully free.
9–10 PM is free.
```

Gemini can then reason about what would be the best option.

This separation is important.

---

# 13. Planned vs Actual Behavior

A major concept in the system:

> **PLAN = what was supposed to happen**

> **ACTIVITY = what actually happened**

Example:

```text
Planned:
DSA 7–8 PM

Actual:
Started 7:10
Finished 7:48
```

Or:

```text
Planned:
DSA 7–8 PM

Actual:
Never started
```

This historical data enables accurate analytics and context-aware coaching.

---

# 14. Task Status Concepts

Potential statuses:

```text
PENDING
COMPLETED
OVERDUE
CANCELLED
```

Missed sessions should be treated as an activity/schedule concept rather than blindly making every missed scheduled session a permanent task status.

This distinction allows:

- The task to remain pending
- One scheduled occurrence to be marked missed
- Future occurrences to continue normally

---

# 15. Initial API Direction

The backend can be a single Node.js + Express application.

It does NOT need microservices.

Suggested domains:

```text
/api/tasks
/api/habits
/api/events
/api/schedule
/api/reminders
/api/analytics
/api/ai
```

## Task APIs

```text
POST   /api/tasks
GET    /api/tasks
PATCH  /api/tasks/:id
DELETE /api/tasks/:id
POST   /api/tasks/:id/complete
```

## Habit APIs

```text
POST   /api/habits
GET    /api/habits
PATCH  /api/habits/:id
DELETE /api/habits/:id
POST   /api/habits/:id/complete
```

## Event APIs

```text
POST   /api/events
GET    /api/events
PATCH  /api/events/:id
DELETE /api/events/:id
```

## Schedule APIs

```text
GET    /api/schedule
POST   /api/schedule
PATCH  /api/schedule/:id
DELETE /api/schedule/:id
```

## Availability

```text
GET /api/schedule/availability?date=...
```

## Reminder APIs

```text
POST   /api/reminders
GET    /api/reminders
PATCH  /api/reminders/:id
DELETE /api/reminders/:id
```

## Analytics

```text
GET /api/analytics/summary
GET /api/analytics/weekly
```

## AI

The initial conversational endpoint can be:

```text
POST /api/ai/chat
```

Request example:

```json
{
  "message": "When am I free Saturday? I want to hang out."
}
```

The AI controller determines intent, retrieves relevant context, calls Gemini, validates the response, and returns the result.

---

# 16. High-Level Request Flow

For a normal manual action:

```text
React
 ↓
Express API
 ↓
Business Logic
 ↓
MongoDB
 ↓
JSON Response
 ↓
React
```

For AI:

```text
React
 ↓
POST /api/ai/chat
 ↓
AI Controller
 ↓
Intent/context determination
 ↓
Relevant database queries
 ↓
Context construction
 ↓
Gemini API
 ↓
Structured AI response
 ↓
Backend validation
 ↓
React
```

For an AI action:

```text
User request
 ↓
Gemini proposes action
 ↓
User confirms
 ↓
Backend validates
 ↓
Business logic
 ↓
MongoDB
 ↓
Updated UI
```

---

# 17. High-Level System Architecture

```text
                         USER
                          │
              ┌───────────┴───────────┐
              │                       │
        Manual Interaction       AI Interaction
              │                       │
              └───────────┬───────────┘
                          ▼
                    React Frontend
                          │
                          ▼
                   Node.js / Express
                          │
       ┌──────────────────┼────────────────────┐
       │                  │                    │
       ▼                  ▼                    ▼
  Productivity      Scheduling             AI Service
    Services           Engine                  │
       │                  │                    │
       └──────────────────┼────────────────────┤
                          │                    ▼
                          ▼               Gemini API
                     MongoDB
```

---

# 18. Core Product Loop

The entire application can be understood as a feedback loop:

```text
PLAN
  ↓
ACT
  ↓
TRACK
  ↓
ANALYZE
  ↓
ADAPT
  ↓
PLAN AGAIN
```

This loop is the central idea behind the project.

The AI becomes useful because it can interpret the historical data and help the user adapt rather than simply generating a static schedule once.

---

# 19. Example End-to-End Scenarios

## Scenario A — Normal task management

User creates:

```text
DSA practice
2 hours
High priority
No fixed deadline
```

Application stores it.

No AI required.

---

## Scenario B — Find free time

User:

> "When am I free Saturday?"

System calculates availability.

AI explains:

> "You're free 2–4 PM and 7–10 PM."

No database modification occurs.

---

## Scenario C — Schedule an event

User:

> "I want to hang out Saturday evening."

AI checks availability.

AI:

> "7–10 PM is free. Do you want me to add the hangout there?"

User confirms.

Backend creates event and schedule item.

---

## Scenario D — Missed task

User misses a scheduled DSA session.

Application records:

```text
Schedule occurrence → MISSED
```

Task can remain pending.

AI can later suggest a recovery schedule.

---

## Scenario E — Personal coaching

User:

> "Why do I keep procrastinating?"

Backend retrieves relevant productivity history.

Gemini gives personalized advice.

No task needs to be created.

---

## Scenario F — Rescheduling

User:

> "Move my DSA because I have to go out."

AI finds conflict and suggests another free slot.

User confirms.

Backend updates schedule.

---

# 20. Frontend Direction

The main frontend is React.

Likely screens/components:

```text
Dashboard
Task List
Task Creation/Edit UI
Habit Section
Calendar / Schedule
Reminders
Analytics
AI Coach Chat
```

The UI should make manual management easy even when the AI is not being used.

The AI should feel like an assistant layered on top of the core application.

---

# 21. State Management

Frontend state management has NOT been finalized.

Redux Toolkit is not part of the AI memory architecture.

AI conversation memory is a backend/database concept.

For the frontend, a decision can later be made between:

- React state
- Context
- Redux Toolkit
- Other API/data-fetching approaches

This should be chosen based on actual UI complexity instead of forcing Redux into the project.

---

# 22. Current Technology Scope

## MVP

```text
Frontend:
React

Backend:
Node.js
Express

Database:
MongoDB

AI:
Google Gemini API

Communication:
REST-style HTTP APIs
JSON
```

No authentication is required for MVP.

No mobile application is required.

No voice interface is required.

No push notifications are required.

---

# 23. Future Scope

The following are intentionally future features:

## React Native Android application

A mobile client can later reuse the same backend and database.

Architecture:

```text
React Web ─────────┐
                   ├── Backend ─── MongoDB
React Native ──────┘       │
                           └── Gemini
```

## Push notifications

Once a mobile app exists, push notifications can be used for:

- Reminders
- Schedule start alerts
- Missed-task alerts
- Habit reminders
- Deadline warnings

## Voice Assistant

Potential future interaction:

```text
Voice
 ↓
Speech to Text
 ↓
AI / Intent processing
 ↓
Backend action
 ↓
Text-to-Speech
```

Examples:

> "Add DSA tomorrow at 7 PM."

> "When am I free tonight?"

> "Why am I so behind this week?"

## Authentication

Future multi-user support may include:

- Registration
- Login
- User profiles
- Cloud synchronization
- Per-user data isolation

## More advanced personalization

Future versions could include:

- Long-term preference memory
- More advanced behavioral pattern detection
- Calendar integrations
- Email integration
- Wearable/activity integrations
- Intelligent recurring schedule optimization

These are NOT part of the MVP.

---

# 24. Scope Boundaries

To keep the college mini-project manageable, the MVP should avoid:

- Microservices
- Complex authentication
- Mobile app development
- Voice interfaces
- Push notification infrastructure
- Autonomous AI modifications
- Full general-purpose AI memory
- Overly complex recommendation algorithms
- Unnecessary third-party integrations

The project should demonstrate:

1. A functioning full-stack web application.
2. Proper relational database design.
3. Scheduling logic.
4. Productivity tracking.
5. Meaningful Gemini integration.
6. Context-aware AI behavior.
7. Safe action confirmation.

---

# 25. Main Design Principles

### Principle 1 — Manual functionality must work without AI

The user should be able to use the app as a productivity tool even if Gemini is unavailable.

### Principle 2 — AI should enhance, not replace

The AI is an assistant and coach.

### Principle 3 — Relevant context only

Do not send all stored data to Gemini for every request.

### Principle 4 — Application is source of truth

Schedules, streaks, task state, and availability are determined by application logic.

### Principle 5 — User remains in control

AI can suggest changes, but schedule/data mutations should require user confirmation when appropriate.

### Principle 6 — Deterministic logic stays deterministic

Use backend code/SQL for calculations such as:

- Free time
- Streaks
- Completion rates
- Conflicts
- Durations
- Counts

Use AI for:

- Reasoning
- Recommendations
- Explanation
- Coaching
- Natural-language understanding

---

# 26. Academic Project Structure to Prepare Later

The final college material should contain exactly these sections:

1. Introduction
2. Problem Statement
3. Objective
4. Analysis Overview
5. System Requirement
6. System Design (UML etc.)
7. Limitations & Future Scope
8. Conclusion
9. References

The following technical artifacts can be derived from the architecture:

- Use Case Diagram
- System Architecture Diagram
- ER Diagram
- Class Diagram
- Sequence Diagram(s)
- Activity Diagram
- Component/Module diagram if required

---

# 27. What Still Needs to Be Designed

The high-level product decisions are now mostly settled.

Next technical design tasks:

1. Final MongoDB schema
2. Table relationships and foreign keys
3. Exact schedule representation
4. Habit recurrence representation
5. Missed-task/activity model
6. AI intent/context-selection design
7. Gemini request/response schemas
8. Backend folder structure
9. Exact API request/response contracts
10. React frontend structure
11. UML/ER diagrams
12. Testing strategy
13. Final project documentation
14. Presentation content

---

# 28. Current Project Consensus

The project we are designing is:

> **A React-based web application for personal time management that allows users to manage tasks, events, habits, reminders and schedules, track actual productivity, and interact with a context-aware Gemini-powered AI coach for planning, availability questions, rescheduling, productivity analysis, task decomposition and personal productivity advice.**

The AI does not blindly control the system.

Instead:

> **The application stores and validates the user's reality, while Gemini acts as an intelligent reasoning and coaching layer.**

Current MVP:

```text
React
+
Node.js / Express
+
MongoDB
+
Gemini API
```

Future:

```text
React Native
+
Push Notifications
+
Voice Assistant
+
Authentication
+
Advanced personalization
```

This document is the current source of truth for the project and should be updated whenever a major design decision changes.