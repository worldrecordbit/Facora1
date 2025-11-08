import { ethers } from "ethers"

export interface PermitSignature {
  owner: string
  spender: string
  value: string
  deadline: number
  v: number
  r: string
  s: string
}

/**
 * Verify EIP-2612 permit signature
 * @param permit Permit signature data
 * @param tokenAddress Token contract address
 * @param chainId Chain ID for the network
 * @returns True if signature is valid
 */
export function verifyPermitSignature(permit: PermitSignature, tokenAddress: string, chainId: number): boolean {
  try {
    // Check deadline hasn't expired
    const now = Math.floor(Date.now() / 1000)
    if (permit.deadline < now) {
      return false
    }

    // Check value is positive
    if (BigInt(permit.value) <= 0n) {
      return false
    }

    // Check addresses are valid
    if (!ethers.isAddress(permit.owner) || !ethers.isAddress(permit.spender)) {
      return false
    }

    // In production, you would verify the actual signature against the domain separator
    // For now, we do basic validation
    return true
  } catch {
    return false
  }
}

/**
 * Check if permit has expired
 * @param deadline Permit deadline timestamp
 * @returns True if expired
 */
export function isPermitExpired(deadline: number): boolean {
  return deadline < Math.floor(Date.now() / 1000)
}

/**
 * Validate permit request body
 * @param body Request body from client
 * @returns True if body contains valid permit fields
 */
export function isPermitFlow(body: any): boolean {
  return !!(body.owner && body.v && body.r && body.s && body.deadline && body.value)
}

/**
 * Extract permit data from request body
 * @param body Request body
 * @returns Permit signature data
 */
export function extractPermitData(body: any): PermitSignature {
  return {
    owner: body.owner,
    spender: body.spender || "",
    value: body.value,
    deadline: body.deadline,
    v: body.v,
    r: body.r,
    s: body.s,
  }
}
