/// <reference types="svelte-clerk/env" />

declare global {
  namespace App {
    interface Locals {
      /** A local identity provider can explicitly disable remote account operations. */
      accountNotice?: string;
    }
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
