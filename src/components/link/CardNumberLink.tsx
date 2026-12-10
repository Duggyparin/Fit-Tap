import { useState, type FormEvent } from 'react'
import { linkCardByNumber } from '../../lib/data'
import { useAction } from '../../lib/useAction'
import { useOnline } from '../../lib/useOnline'
import Button from '../Button'
import Field from '../Field'

export default function CardNumberLink({
  memberId,
  onLinked,
}: {
  memberId: string
  onLinked: () => void
}) {
  const online = useOnline()
  const [number, setNumber] = useState('')
  const [refused, setRefused] = useState<string | null>(null)
  const link = useAction()
  const error = refused ?? link.error

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!online) return
    if (!number.trim()) return setRefused('Enter the number printed on the card.')
    void link.run(async () => {
      const problem = await linkCardByNumber(memberId, number)
      setRefused(problem)
      if (!problem) onLinked()
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field
        label="Card number"
        value={number}
        onChange={(e) => {
          setNumber(e.target.value)
          setRefused(null)
          link.setError(null)
        }}
        error={error}
        hint="The short number printed on the card, for example IR-0013."
        autoCapitalize="characters"
        autoComplete="off"
      />
      <Button
        type="submit"
        loading={link.busy}
        disabled={!online || link.busy}
      >
        {link.busy ? 'Linking…' : 'Link card'}
      </Button>
      {!online && <p className="text-sm text-ink-muted">Reconnect to the internet to link.</p>}
    </form>
  )
}
