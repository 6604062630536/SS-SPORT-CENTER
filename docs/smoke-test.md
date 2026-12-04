# SS SPORT CENTER Smoke Test

Run these checks against the separate test deployment on a real iOS device
(Safari) and Android device (Chrome). Record the result for each platform.

| # | Check | Expected result | iOS Safari | Android Chrome |
|---|---|---|---|---|
| 1 | Open the main URL while logged out | Redirects to the login page | [ ] | [ ] |
| 2 | Log in with a valid full name and email | Opens the index without a blank page | [ ] | [ ] |
| 3 | Log in with invalid details | Shows the existing Thai error message | [ ] | [ ] |
| 4 | Log in as a user who has not answered the quiz; submit it empty, then select answers and submit | Empty submission warns; valid submission succeeds and opens the index | [ ] | [ ] |
| 5 | View the index | Available/total card counts and morning/afternoon card statuses (free, busy, closed) are correct | [ ] | [ ] |
| 6 | Select an available time slot | It becomes selected and the summary bar with the loan button appears | [ ] | [ ] |
| 7 | Open the loan form from the summary bar | The selected card and slot are preset; hour choices are limited to that slot | [ ] | [ ] |
| 8 | Complete the loan form, review, acknowledge, and submit | Success is shown, a row is added to `คำขอยืมบัตร`, and the available count decreases | [ ] | [ ] |
| 9 | Select a card/time slot that is already busy; attempt a direct submission | The button is disabled for the busy slot and the server rejects direct submission | [ ] | [ ] |
| 10 | Open the return form | The card dropdown contains only cards borrowed by the signed-in user | [ ] | [ ] |
| 11 | Complete and submit the return form | Success is shown, a return row is added to the sheet, and the card becomes available | [ ] | [ ] |
| 12 | Check the time controls on all forms | Times use 24-hour dropdowns; no AM/PM is shown | [ ] | [ ] |
| 13 | Use “Back to home” on each page | Returns to the index without requiring another login | [ ] | [ ] |
| 14 | Leave the index open for over one minute, then switch to another app/tab | The table refreshes while visible and does not poll while in the background | [ ] | [ ] |
| 15 | Open `?action=stats` and `?action=cards` | Each returns JSON in the existing format | [ ] | [ ] |
| 16 | Open the app in the LINE in-app browser | The page renders and is not blank | [ ] | [ ] |
| 17 | Open either request form during weekday/weekend opening hours, then try again outside those hours | Both forms show current booking availability; review/submit is rejected outside the configured hours | [ ] | [ ] |
| 18 | Log in with a directory row containing prefix, department, and staff group | Matching prefix, department, and employee type are prefilled on the loan form | [ ] | [ ] |
| 19 | Inspect employee-type choices | “อื่นๆ” is not offered | [ ] | [ ] |
| 20 | Run `sendReturnReminders()` with an overdue “ยังไม่คืน” row and a returned row | Only the overdue loan receives reminder 1; status and reminder timestamp are stored, and rerunning does not resend | [ ] | [ ] |
| 21 | Set a pending loan's reminder status to “เตือนครั้งที่ 1” and its reminder timestamp to over 24 hours ago | Reminder 2 is sent once and its status is updated | [ ] | [ ] |

## Test record

- Test deployment URL/version:
- Test date:
- Tester:
- Issues or notes:
