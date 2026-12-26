import { Redirect } from 'expo-router'

// A "Manage booking" link from an SMS or email opened in the app. The app finds the client's bookings by their
// verified phone, so it shows My bookings (the booking is there) instead of using the link's token.
export default function ManageLink() {
  return <Redirect href="/" />
}
