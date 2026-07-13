package com.library;

import java.util.ArrayList;
import java.util.List;

/**
 * Abstract class representing a Library Member.
 * Demonstrates Abstraction, Encapsulation, and Polymorphism.
 */
public abstract class Member {
    private final String memberId;
    private final String name;
    private final List<LibraryItem> borrowedItems;

    /**
     * Constructs a Member.
     *
     * @param memberId Unique member ID.
     * @param name     Name of the member.
     */
    protected Member(String memberId, String name) {
        this.memberId = memberId;
        this.name = name;
        this.borrowedItems = new ArrayList<>();
    }

    public String getMemberId() {
        return memberId;
    }

    public String getName() {
        return name;
    }

    public List<LibraryItem> getBorrowedItems() {
        return new ArrayList<>(borrowedItems); // Return a copy to preserve encapsulation
    }

    /**
     * Abstract method defining the maximum borrow limit.
     * Polymorphic implementation details are left to subclasses (Student vs Staff).
     */
    public abstract int getMaxBorrowLimit();

    /**
     * Abstract method defining the type of member (e.g. Student, Staff).
     */
    public abstract String getMemberType();

    /**
     * Borrows a library item if the limit has not been reached and the item is available.
     *
     * @param item The item to borrow.
     * @return true if successfully borrowed, false otherwise.
     */
    public boolean borrowItem(LibraryItem item) {
        if (borrowedItems.size() >= getMaxBorrowLimit()) {
            System.out.println("Borrow limit reached for member: " + name + " (Limit: " + getMaxBorrowLimit() + ")");
            return false;
        }
        if (item.isBorrowed()) {
            System.out.println("Item '" + item.getTitle() + "' is already borrowed.");
            return false;
        }
        if (item.borrowItem()) {
            borrowedItems.add(item);
            return true;
        }
        return false;
    }

    /**
     * Returns a library item.
     *
     * @param item The item to return.
     * @return true if successfully returned, false otherwise.
     */
    public boolean returnItem(LibraryItem item) {
        if (borrowedItems.contains(item)) {
            if (item.returnItem()) {
                borrowedItems.remove(item);
                return true;
            }
        }
        return false;
    }

    @Override
    public String toString() {
        return String.format("[%s] %s (%s) - Borrowed Items: %d/%d",
                memberId, name, getMemberType(), borrowedItems.size(), getMaxBorrowLimit());
    }
}
