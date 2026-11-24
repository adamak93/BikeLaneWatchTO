/* A link to a page of this site. Switches tabs without reloading, and keeps ?demo so sample data stays on. */
import { Link, useLocation, type LinkProps } from 'react-router'
import { withSearch } from '../../utils/paths'

type SiteLinkProps = Omit<LinkProps, 'to'> & { to: string }

export function SiteLink({ to, ...rest }: SiteLinkProps) {
  const { search } = useLocation()
  return <Link to={withSearch(to, search)} {...rest} />
}
