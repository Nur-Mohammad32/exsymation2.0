# **Exsymation \- Database Tables**

## **Teacher**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| name | String |
| email | String |
| phone | String |
| nid | String |
| photo | String |
| password | String |
| status | Enum(active/inactive) |

## **Course**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| course\_code | String |
| course\_name | String |
| course\_type | Enum (Theory / Lab) |

## **Semester Course**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| semester | Number (1-10) |
| course\_list | List of course code |

## **Department Chairman**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| teacher\_id | String |
| status | Enum (Active / Inactive) |

## **Exam Committee**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| chairman | String (teacher\_id) |
| member1 | String (teacher\_id) |
| member2 | String (teacher\_id) |
| external | Number (Phone) |
| session | String |
| semester | Number |
| start | DATE |
| end | DATE |
| status | Enum (active / inactive) |
| tabulator1 | String(teacher\_id) |
| tabulator2 | String(teacher\_id) |

## **Session**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| session | String |
| batch | String |
| current\_semester | Number (1-10) |
| status | Enum (active/inactive) |

## **Routine**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| session | String |
| semester | Number (1-10) |
| date | DATE |
| time | TIME |
| inv\_list | List of invigilators |
| course\_id (mongodb) | String |

## **Notification**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| from | String(teacher\_id) |
| to | List(teacher\_id) |

## **Course Assignment**

| Attribute | Type |
| :---- | :---- |
| id (mongodb) | String |
| session | Text |
| semester | Number |
| course\_code | String |
| first\_examiner | List(teacher\_id) |
| second\_examiner | String(teacher\_id (mongodb)) |
| third\_examiner | Pair(teacher\_id, student\_count) |

## **Admin**

| id (mongodb) | String |
| :---- | :---- |
| username | String |
| password | String |

## **Exam committee workflow (added December 2026)**

New fields on existing collections:

| Collection | Field | Meaning |
| :---- | :---- | :---- |
| Exam Committee | status | active / completed / inactive |
| Exam Committee | pastChairmen | Replaced chairmen: teacher, replacedAt |
| Routine | kind | theory / lab |
| Routine | startsAt, endsAt | Exact period, used to detect clashes |
| Routine | status, publishedAt | draft / published. Older rows without a status count as published |
| Course Assignment | firstExaminers | The course teachers. Now recorded by the admin |
| Notification | link | Page to open in the client |
| Teacher | nameBangla, designation, address | Entered by the admin. Printed on the bill form |

## **Payment Rate**

| Attribute | Type |
| :---- | :---- |
| duty | One of the duties in server/src/config/duties.js |
| unit | person / course / student / exam |
| rate | Number, or null when not set |

## **Proceedings (কার্যবিবরণী)**

One document per semester. Its sections follow the department's sample and are listed in server/src/config/proceedingsLayout.js.

| Attribute | Type |
| :---- | :---- |
| committee, semester | Exam Committee id, 1 to 10 |
| version, revision | Number |
| status | draft / verified (shown as finalized) / published (shown as sent, never public) |
| university, department | Text |
| sections | Rows of each section. A row that names a person holds their teacher id, if they have an account |
| vivaCount | Number of viva examinees, as text |
| snapshot | Copy of the examination when generated |
| recipients | Every teacher named in the sections. Only they and the committee chairman can open it |
| pdf | The file that was sent |

## **Bill**

A temporary sample. One per teacher and Proceedings document. What it contains is decided only in server/src/config/billTemplate.js.

| Attribute | Type |
| :---- | :---- |
| teacher, proceedings | Ids, unique together |
| template | Version of the bill format |
| header, items | Copy of the details and lines when generated |
| total, complete | Number, and false while a rate or quantity is missing |
