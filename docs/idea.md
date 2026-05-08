## Context
Specialist doctor visits are often inefficient due to the need to repeatedly reconstruct the patient’s medical history and the fragmentation of medical records across multiple sources. MedBridge addresses this problem by enabling patients to maintain centralized medical documentation and share it with selected doctors during appointments.

## Goal
Deliver a working end-to-end prototype that supports the complete workflow of managing a patient’s medical documentation and doctor appointments.

## Personas

- **Patient** – manages their health profile and medical records, schedules appointments, controls data sharing permissions, and reviews post-visit recommendations.

- **Doctor** – reviews appointment schedules, analyzes patient documentation shared with them, documents visit outcomes, and issues medical recommendations.

## Functional Scope

### Authentication and Authorization

- **Login** using email address and password.
- **Access Control**
  - Patient – access only to their own data and doctors’ appointment slots shared with them.
  - Doctor – access only to their own appointments and patient data shared with them.

## Patient

- **Profile**: first name, last name, date of birth, allergies, chronic conditions, regularly taken medications.
- **Medical Documentation**: files that can be shared with selected doctors.
- **Appointment Scheduling**: selecting a doctor and a suitable appointment slot.
- **Visit History**: access to full summaries of completed appointments.

## Doctor

- **Profile**: first name, last name, specialization, available appointment slots.
- **Doctor Dashboard**: schedule of booked appointments with access to patient data and shared medical documentation.
- **Visit Summary**: diagnosis, recommendations, prescribed medications, and referrals for medical tests.

## Assumptions and Constraints

- The prototype is **not required** to comply with regulations such as GDPR or HIPAA.
- No registration flow – access is available only through login using a predefined user database.
- No payment processing within the application.
- No email notifications.
- Single time zone and single interface language (PL or EN).
- No production environment required. The presentation can be conducted locally.

## Definition of Done

Two users – one in the patient role and one in the doctor role – complete the entire process: from login, through profile configuration, document sharing, and appointment booking, to the final visit summary.

### Patient

#### Before the Appointment

1. Log in to the system as a patient.
2. Edit the patient profile.
3. Upload medical documentation.
4. Schedule a doctor appointment (select doctor and time slot).
5. Grant the doctor access to medical data.

#### After the Appointment

1. Access the visit summary.

### Doctor

#### Before the Appointment

1. Log in to the system as a doctor.
2. Edit the doctor profile.
3. Publish available appointment slots.
4. View the schedule of booked appointments.
5. Access patient data and medical documentation.

#### After the Appointment

1. Add a visit summary.
