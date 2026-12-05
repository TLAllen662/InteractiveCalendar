import { getCsrfToken } from '../utils/security.js'

function CsrfField() {
  return <input type="hidden" name="csrfToken" value={getCsrfToken()} readOnly />
}

export default CsrfField
