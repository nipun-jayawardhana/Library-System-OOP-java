package com.library;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Controller/Manager class representing the Library system.
 * Manages collections of items and members, and controls interactions.
 */
public class Library {
    private final Map<String, LibraryItem> items;
    private final Map<String, Member> members;

    public Library() {
        this.items = new HashMap<>();
        this.members = new HashMap<>();
    }

    public void clear() {
        for (Member member : members.values()) {
            for (LibraryItem item : member.getBorrowedItems()) member.returnItem(item);
        }
        items.clear();
        members.clear();
    }

    /**
     * Adds an item to the library catalog.
     * @param item The library item to add.
     */
    public void addItem(LibraryItem item) {
        if (items.containsKey(item.getItemId())) {
            System.out.println("Error: Item ID already exists in catalog: " + item.getItemId());
            return;
        }
        items.put(item.getItemId(), item);
        System.out.println("Item successfully added: " + item.getTitle());
    }

    /**
     * Registers a new member in the library.
     * @param member The member to register.
     */
    public void registerMember(Member member) {
        if (members.containsKey(member.getMemberId())) {
            System.out.println("Error: Member ID already registered: " + member.getMemberId());
            return;
        }
        members.put(member.getMemberId(), member);
        System.out.println("Member registered successfully: " + member.getName());
    }

    public LibraryItem getItem(String itemId) {
        return items.get(itemId);
    }

    public Member getMember(String memberId) {
        return members.get(memberId);
    }

    public List<LibraryItem> getAllItems() {
        return new ArrayList<>(items.values());
    }

    public List<Member> getAllMembers() {
        return new ArrayList<>(members.values());
    }

    /**
     * Borrows an item for a specific member.
     *
     * @param memberId The ID of the member borrowing.
     * @param itemId   The ID of the item to borrow.
     * @return true if borrowing succeeded, false otherwise.
     */
    public boolean borrowItem(String memberId, String itemId) {
        Member member = members.get(memberId);
        if (member == null) {
            System.out.println("Error: Member not found with ID: " + memberId);
            return false;
        }

        LibraryItem item = items.get(itemId);
        if (item == null) {
            System.out.println("Error: Item not found with ID: " + itemId);
            return false;
        }

        if (member.borrowItem(item)) {
            System.out.println("Success: " + member.getName() + " borrowed '" + item.getTitle() + "'");
            return true;
        } else {
            System.out.println("Failure: Could not complete borrow request.");
            return false;
        }
    }

    /**
     * Returns a borrowed item.
     *
     * @param memberId The ID of the member returning.
     * @param itemId   The ID of the item to return.
     * @return true if return succeeded, false otherwise.
     */
    public boolean returnItem(String memberId, String itemId) {
        Member member = members.get(memberId);
        if (member == null) {
            System.out.println("Error: Member not found with ID: " + memberId);
            return false;
        }

        LibraryItem item = items.get(itemId);
        if (item == null) {
            System.out.println("Error: Item not found with ID: " + itemId);
            return false;
        }

        if (member.returnItem(item)) {
            System.out.println("Success: " + member.getName() + " returned '" + item.getTitle() + "'");
            return true;
        } else {
            System.out.println("Failure: Item was not borrowed by this member.");
            return false;
        }
    }

    /**
     * Search for items by title or creator (author/publisher). Case-insensitive.
     *
     * @param query The search keyword.
     * @return A list of matching LibraryItems.
     */
    public List<LibraryItem> searchItem(String query) {
        List<LibraryItem> results = new ArrayList<>();
        String lowerQuery = query.toLowerCase();
        for (LibraryItem item : items.values()) {
            if (item.getTitle().toLowerCase().contains(lowerQuery) ||
                item.getCreator().toLowerCase().contains(lowerQuery)) {
                results.add(item);
            }
        }
        return results;
    }
}
