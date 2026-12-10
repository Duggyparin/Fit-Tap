import { Headset } from 'lucide-react'
import { Link } from 'react-router'
import Icon from './Icon'

// Opens "Contact FitTap" (FitTap's number, email, social pages and the
// feedback link).
export default function ContactLink({ className }: { className: string }) {
  return (
    <Link to="/contact" className={className}>
      <Icon icon={Headset} />
      Contact FitTap
    </Link>
  )
}
