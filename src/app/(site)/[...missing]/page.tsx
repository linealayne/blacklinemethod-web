import { notFound } from 'next/navigation'

// The marketing pages and the portal each have their own root layout, so an
// unknown address is caught here and shown as the site's 404, inside the
// site's header and footer, exactly as before.
export default function Missing() {
  notFound()
}
