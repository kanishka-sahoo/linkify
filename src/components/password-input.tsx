import { forwardRef, useState } from 'react'
import type { ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { InputGroup, InputGroupInput, InputGroupAddon, InputGroupButton } from './ui/input-group'
import { cn } from '~/lib/utils'

/** Password field with a show/hide toggle, for long or temporary passwords people need to check. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<ComponentProps<typeof InputGroupInput>, 'type'>>(
  ({ className, ...props }, ref) => {
    const [shown, setShown] = useState(false)
    return (
      <InputGroup className={cn('h-9', className)}>
        <InputGroupInput ref={ref} type={shown ? 'text' : 'password'} className="h-full" {...props} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-sm"
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-pressed={shown}
          >
            {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    )
  },
)
PasswordInput.displayName = 'PasswordInput'
